export const AUTH_BASE_PATH = "/api/auth";

export type AuthHandlerOptions = {
  /** Endpoints (below the base path) that are passed on, with their method. */
  endpoints: Record<string, string>;
  /** `AUTH_URL`; when set, Better Auth already decides `Secure` by its scheme. */
  configuredURL: string | undefined;
  /** Trust `X-Forwarded-Proto` (see `AUTH_TRUST_HOST`). */
  trustProxyHeaders: boolean;
  /**
   * Runs before an allowed request is handled; a returned response (e.g. a
   * 429 of the rate limit) is sent instead.
   */
  beforeHandle?: (request: Request, path: string) => Promise<Response | null>;
};

export function isHttpsRequest(request: Request, trustProxyHeaders: boolean) {
  if (trustProxyHeaders) {
    const proto = request.headers
      .get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim()
      .toLowerCase();
    if (proto) return proto === "https";
  }
  return new URL(request.url).protocol === "https:";
}

/** Adds `Secure` to every cookie the response sets. */
export function withSecureCookies(response: Response) {
  const cookies = response.headers.getSetCookie();
  if (cookies.length === 0) return response;

  const headers = new Headers(response.headers);
  headers.delete("set-cookie");
  for (const cookie of cookies) {
    headers.append(
      "set-cookie",
      /;\s*secure\s*(;|$)/i.test(cookie) ? cookie : `${cookie}; Secure`,
    );
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/**
 * Wraps Better Auth's request handler for `/api/auth/*`: only the listed
 * endpoints are reachable (everything else is a 404), and cookies are marked
 * `Secure` on HTTPS requests. The latter keeps plain-HTTP installations (e.g.
 * in an intranet) working without configuration, as with Auth.js before.
 */
export function createAuthRouteHandler(
  handler: (request: Request) => Promise<Response>,
  {
    endpoints,
    configuredURL,
    trustProxyHeaders,
    beforeHandle,
  }: AuthHandlerOptions,
) {
  return async (request: Request): Promise<Response> => {
    const { pathname } = new URL(request.url);
    const path = pathname.startsWith(`${AUTH_BASE_PATH}/`)
      ? pathname.slice(AUTH_BASE_PATH.length)
      : null;
    const method = path === null ? undefined : endpoints[path];
    if (!method) return new Response(null, { status: 404 });
    if (request.method !== method) {
      return new Response(null, { status: 405, headers: { Allow: method } });
    }

    const rejected = await beforeHandle?.(request, path!);
    if (rejected) return rejected;

    const response = await handler(request);
    if (configuredURL || !isHttpsRequest(request, trustProxyHeaders)) {
      return response;
    }
    return withSecureCookies(response);
  };
}
