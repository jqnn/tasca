import { isDemoRestrictedError } from "~/lib/demo";
import { isRateLimitedError } from "~/lib/rate-limit";

/**
 * Turns a failed request into something a user can act on: what went wrong in
 * plain words (`errors.cause.*`) and, for unexpected server errors, the id
 * under which the server logged it. Client-safe: no server imports.
 */
export type ErrorCause =
  | "offline"
  | "network"
  | "rateLimited"
  | "session"
  | "forbidden"
  | "notFound"
  | "invalid"
  | "demo"
  | "server";

type ErrorData = { code?: unknown; errorId?: unknown; httpStatus?: unknown };

function dataOf(error: unknown): ErrorData | null {
  if (typeof error !== "object" || error === null) return null;
  const { data } = error as { data?: unknown };
  return typeof data === "object" && data !== null ? data : null;
}

const CAUSE_BY_CODE: Record<string, ErrorCause> = {
  UNAUTHORIZED: "session",
  FORBIDDEN: "forbidden",
  NOT_FOUND: "notFound",
  BAD_REQUEST: "invalid",
  CONFLICT: "invalid",
  PRECONDITION_FAILED: "invalid",
  PAYLOAD_TOO_LARGE: "invalid",
  UNPROCESSABLE_CONTENT: "invalid",
};

function isOnline() {
  return typeof navigator === "undefined" || navigator.onLine !== false;
}

/**
 * Next.js logs errors of server-rendered data under this number and passes
 * only the number on to the browser. (Its own control flow, such as
 * redirects, uses digests in words.)
 */
function digestOf(error: unknown): string | null {
  if (typeof error !== "object" || error === null) return null;
  const { digest } = error as { digest?: unknown };
  return typeof digest === "string" && /^\d/.test(digest) ? digest : null;
}

export function describeError(
  error: unknown,
  online = isOnline(),
): { cause: ErrorCause; id: string | null } {
  if (isDemoRestrictedError(error)) return { cause: "demo", id: null };
  if (isRateLimitedError(error)) return { cause: "rateLimited", id: null };

  const data = dataOf(error);
  if (data) {
    return {
      cause: CAUSE_BY_CODE[String(data.code)] ?? "server",
      id: typeof data.errorId === "string" ? data.errorId : null,
    };
  }

  // without an answer from the server there is no `data`: the request never
  // arrived, or something in between (e.g. a proxy) answered instead
  if (error instanceof Error && error.name === "TRPCClientError") {
    return { cause: online ? "network" : "offline", id: null };
  }
  const digest = digestOf(error);
  // an error with a digest did come from the server
  if (digest) return { cause: "server", id: digest };
  return { cause: online ? "server" : "offline", id: null };
}

/** The server refused because something like this already exists. */
export function isConflictError(error: unknown): boolean {
  return dataOf(error)?.code === "CONFLICT";
}

/**
 * Whether asking again can help. The server's "no" (missing permission,
 * invalid input, …) stays a "no"; outages and server errors may pass.
 */
export function isRetryableError(error: unknown): boolean {
  if (isRateLimitedError(error)) return false;
  const status = dataOf(error)?.httpStatus;
  return typeof status !== "number" || status >= 500 || status === 408;
}
