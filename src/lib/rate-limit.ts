/**
 * Client side of the website rate limit (see `~/server/rate-limit`).
 * Client-safe: no server imports.
 */

/** Message of the tRPC error thrown when the website rate limit is exceeded. */
export const RATE_LIMITED_MESSAGE = "rate-limited";

/** True for the tRPC error of an exceeded rate limit (client or server). */
export function isRateLimitedError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  // TRPCClientError carries the code in `data`, TRPCError in `code`
  const { data, code } = error as { data?: { code?: unknown }; code?: unknown };
  return data?.code === "TOO_MANY_REQUESTS" || code === "TOO_MANY_REQUESTS";
}

let lastRateLimitedAt = 0;

/** Remembers that a request was just rejected by the rate limit. */
export function markRateLimited(now = Date.now()) {
  lastRateLimitedAt = now;
}

/**
 * Whether a request was rejected by the rate limit a moment ago. The generic
 * error toast is skipped then, because a dedicated one is already shown.
 */
export function wasRecentlyRateLimited(now = Date.now()) {
  return now - lastRateLimitedAt < 2_000;
}
