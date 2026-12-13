import type { Session } from "~/server/auth/session";
import type { db as Db } from "~/server/db";
import { createCaller } from "~/server/api/root";
import {
  authenticateApiKey,
  readApiKey,
  type ApiKeyPrincipal,
} from "~/server/api-keys";
import { INT_MAX } from "~/lib/validators";
import { getClientIp } from "~/server/auth/rate-limit";
import {
  consumeRateLimit,
  ipClient,
  peekRateLimit,
  rateLimitHeaders,
  type RateLimitResult,
} from "~/server/rate-limit";
import { apiError, type ApiError, toApiError } from "./errors";
import { localizedApi, toApiLocale } from "./localize";
import { buildOpenApiDocument } from "./openapi";
import { routes, type HttpMethod, type Route } from "./routes";

export const API_BASE_PATH = "/api/v1";

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};

function json(status: number, body: unknown, headers?: HeadersInit) {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers:
      body === undefined
        ? { "Cache-Control": "no-store", ...headers }
        : { ...JSON_HEADERS, ...headers },
  });
}

function errorResponse(error: ApiError, headers?: HeadersInit) {
  return json(
    error.status,
    {
      error: {
        code: error.code,
        message: error.message,
        ...(error.issues && { issues: error.issues }),
      },
    },
    headers,
  );
}

function rateLimitedResponse(result: RateLimitResult) {
  return errorResponse(apiError("TOO_MANY_REQUESTS"), rateLimitHeaders(result));
}

const ID_SEGMENT = /^[1-9]\d{0,9}$/;

type Match = { route: Route; params: Record<string, number> };

/**
 * Finds the routes whose path matches `segments`. Placeholders only match
 * positive integer ids, so `/tasks/abc` is a 404 rather than a 400.
 */
export function matchRoutes(segments: string[]): Match[] {
  const matches: Match[] = [];
  for (const route of routes) {
    const parts = route.path.split("/").filter(Boolean);
    if (parts.length !== segments.length) continue;

    const params: Record<string, number> = {};
    const matched = parts.every((part, index) => {
      const segment = segments[index]!;
      if (part.startsWith("{") && part.endsWith("}")) {
        if (!ID_SEGMENT.test(segment) || Number(segment) > INT_MAX) {
          return false;
        }
        params[part.slice(1, -1)] = Number(segment);
        return true;
      }
      return part === segment;
    });
    if (matched) matches.push({ route, params });
  }
  return matches;
}

/** Synthetic session so the tRPC procedures run as the key's user. */
function sessionOf(principal: ApiKeyPrincipal): Session {
  const { user } = principal;
  return {
    user: {
      id: String(user.id),
      userName: user.userName,
      displayName: user.displayName,
      email: null,
      image: null,
    },
    expires: new Date(Date.now() + 60_000).toISOString(),
  };
}

async function readBody(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.trim() === "") return undefined;

  const contentType = request.headers.get("content-type") ?? "";
  if (!/^application\/(?:[\w.+-]+\+)?json\b/i.test(contentType)) {
    throw apiError("UNSUPPORTED_MEDIA_TYPE");
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw apiError("INVALID_JSON");
  }
}

/** Public base URL of the API, for the OpenAPI document. */
function apiBaseUrl(request: Request) {
  const configured = process.env.AUTH_URL ?? process.env.NEXTAUTH_URL;
  const origin = configured
    ? new URL(configured).origin
    : new URL(request.url).origin;
  return `${origin}${API_BASE_PATH}`;
}

export type HandleApiRequestOptions = {
  db: typeof Db;
};

/**
 * Handles a request below `/api/v1`. `segments` are the path segments after
 * the base path.
 */
export async function handleApiRequest(
  request: Request,
  segments: string[],
  { db }: HandleApiRequestOptions,
): Promise<Response> {
  const method = request.method.toUpperCase();
  // `RateLimit-*` headers, sent with every response once the key is known
  let limitHeaders: Record<string, string> = {};

  try {
    if (segments.length === 1 && segments[0] === "openapi.json") {
      if (method !== "GET") {
        return errorResponse(apiError("METHOD_NOT_ALLOWED"), { Allow: "GET" });
      }
      // English by default; `?lang=de` returns the German descriptions.
      const lang = new URL(request.url).searchParams.get("lang");
      return json(
        200,
        buildOpenApiDocument(
          apiBaseUrl(request),
          localizedApi(toApiLocale(lang)),
        ),
      );
    }

    const matches = matchRoutes(segments);
    if (matches.length === 0) {
      throw apiError("NOT_FOUND", "Unknown endpoint.");
    }
    const match = matches.find(
      (candidate) => candidate.route.method === method,
    );
    if (!match) {
      const allow = [...new Set(matches.map((m) => m.route.method))].join(", ");
      return errorResponse(apiError("METHOD_NOT_ALLOWED"), { Allow: allow });
    }

    const key = readApiKey(request.headers);
    if (key === null) {
      return errorResponse(apiError("UNAUTHORIZED"), {
        "WWW-Authenticate": 'Bearer realm="tasca"',
      });
    }

    // Invalid keys count against the client's IP address, so guessing keys
    // is limited too, and a client over that limit does not reach the database.
    const ip = ipClient(getClientIp(request));
    const ipLimit = await peekRateLimit(db, "api", ip);
    if (!ipLimit.allowed) return rateLimitedResponse(ipLimit);

    const principal = await authenticateApiKey(db, key);
    if (!principal) {
      await consumeRateLimit(db, "api", ip);
      return errorResponse(
        apiError("UNAUTHORIZED", "The API key is invalid or has expired."),
        { "WWW-Authenticate": 'Bearer realm="tasca", error="invalid_token"' },
      );
    }

    const rateLimit = await consumeRateLimit(
      db,
      "api",
      `key:${principal.apiKeyId}`,
    );
    if (!rateLimit.allowed) return rateLimitedResponse(rateLimit);
    limitHeaders = rateLimitHeaders(rateLimit);

    const body =
      method === "GET" || method === "DELETE"
        ? undefined
        : await readBody(request);

    const caller = createCaller({
      db,
      session: sessionOf(principal),
      headers: request.headers,
      apiKeyId: principal.apiKeyId,
    });

    const result = await match.route.handler({
      caller,
      principal,
      params: match.params,
      query: new URL(request.url).searchParams,
      body,
    });
    return json(result.status, result.body, limitHeaders);
  } catch (error) {
    return errorResponse(toApiError(error), limitHeaders);
  }
}

export const API_METHODS: readonly HttpMethod[] = [
  "GET",
  "POST",
  "PATCH",
  "DELETE",
];
