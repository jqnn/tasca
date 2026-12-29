import "server-only";

/**
 * Simple in-memory limiter for failed logins.
 *
 * State lives in the memory of a single Node.js process: it is reset on
 * restart and NOT shared between instances. With several replicas behind a
 * load balancer the effective limit is multiplied by the number of replicas;
 * use a shared store (e.g. Redis) if that matters.
 */

export const LOGIN_RATE_LIMIT = {
  maxFailures: 10,
  windowMs: 15 * 60 * 1000,
  /** Upper bound for tracked keys to keep memory use bounded. */
  maxEntries: 10_000,
} as const;

type Entry = { failures: number; resetAt: number };

const entries = new Map<string, Entry>();

function prune(now: number) {
  for (const [key, entry] of entries) {
    if (entry.resetAt <= now) entries.delete(key);
  }
  // Still too many live keys: drop the oldest (Map keeps insertion order).
  while (entries.size >= LOGIN_RATE_LIMIT.maxEntries) {
    const oldest = entries.keys().next();
    if (oldest.done) break;
    entries.delete(oldest.value);
  }
}

function liveEntry(key: string, now: number): Entry | undefined {
  const entry = entries.get(key);
  if (entry && entry.resetAt <= now) {
    entries.delete(key);
    return undefined;
  }
  return entry;
}

export function loginRateLimitKey(userName: string, ip: string | null) {
  return `${userName.toLowerCase()}|${ip ?? "unknown"}`;
}

export function isLoginRateLimited(key: string, now = Date.now()): boolean {
  const entry = liveEntry(key, now);
  return !!entry && entry.failures >= LOGIN_RATE_LIMIT.maxFailures;
}

export function recordFailedLogin(key: string, now = Date.now()): void {
  const entry = liveEntry(key, now);
  if (entry) {
    entry.failures += 1;
    return;
  }
  if (entries.size >= LOGIN_RATE_LIMIT.maxEntries) prune(now);
  entries.set(key, {
    failures: 1,
    resetAt: now + LOGIN_RATE_LIMIT.windowMs,
  });
}

export function resetFailedLogins(key: string): void {
  entries.delete(key);
}

/** Forgets the failed logins of a user from every address. */
export function resetAllFailedLogins(userName: string): void {
  const prefix = loginRateLimitKey(userName, "");
  for (const key of entries.keys()) {
    if (key.startsWith(prefix)) entries.delete(key);
  }
}

/** Test helper. */
export function clearLoginRateLimits(): void {
  entries.clear();
}

/**
 * Best-effort client IP. Proxy headers are only trustworthy when the app runs
 * behind a reverse proxy that overwrites them.
 */
export function getClientIp(request: Request | undefined): string | null {
  return request ? getClientIpFromHeaders(request.headers) : null;
}

/** Like {@link getClientIp}, for the headers of a request. */
export function getClientIpFromHeaders(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded ?? headers.get("x-real-ip")?.trim() ?? null;
}
