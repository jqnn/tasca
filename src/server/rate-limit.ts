import "server-only";

import { DEFAULT_SETTINGS } from "~/lib/settings";
import { getSettings } from "~/server/settings";

/**
 * Request rate limits of the website and the REST API.
 *
 * Every client (a signed-in user, an API key or, without either, an IP
 * address) has a token bucket per scope. It holds up to `limit` requests and
 * refills continuously at `limit` requests per minute, so short bursts are
 * fine but a sustained rate above the limit is not. The limits are instance
 * settings; 0 turns a scope off.
 *
 * Like the login limiter (`~/server/auth/rate-limit`), the state lives in the
 * memory of a single Node.js process: it is reset on restart and NOT shared
 * between instances. With several replicas behind a load balancer the
 * effective limit is multiplied by the number of replicas.
 */

export type RateLimitScope = "web" | "api";

export type RateLimitResult = {
  allowed: boolean;
  /** Requests per minute; 0 when the scope is not limited. */
  limit: number;
  /** Requests that may be sent right now. */
  remaining: number;
  /** Seconds until the next request is allowed; 0 when allowed. */
  retryAfter: number;
  /** Seconds until the full limit is available again. */
  reset: number;
};

type Bucket = { tokens: number; updatedAt: number; fullAt: number };

const UNLIMITED: RateLimitResult = {
  allowed: true,
  limit: 0,
  remaining: 0,
  retryAfter: 0,
  reset: 0,
};

export class RateLimiter {
  private readonly buckets = new Map<string, Bucket>();

  /** `maxBuckets` bounds memory use; the least recently used are dropped. */
  constructor(private readonly maxBuckets = 50_000) {}

  /** Counts one request of `key`, unless the limit is exhausted. */
  consume(key: string, limit: number, now = Date.now()): RateLimitResult {
    return this.take(key, limit, now, true);
  }

  /** Like `consume`, but does not count the request. */
  peek(key: string, limit: number, now = Date.now()): RateLimitResult {
    return this.take(key, limit, now, false);
  }

  clear() {
    this.buckets.clear();
  }

  get size() {
    return this.buckets.size;
  }

  private take(
    key: string,
    limit: number,
    now: number,
    count: boolean,
  ): RateLimitResult {
    if (limit <= 0) return UNLIMITED;

    const perMs = limit / 60_000;
    const bucket = this.buckets.get(key);
    // clamped, so a lowered limit applies right away
    let tokens = bucket
      ? Math.min(limit, bucket.tokens + (now - bucket.updatedAt) * perMs)
      : limit;
    const allowed = tokens >= 1;

    if (count) {
      if (allowed) tokens -= 1;
      if (bucket) {
        // re-inserted below, which keeps the map in least-recently-used order
        this.buckets.delete(key);
      } else if (this.buckets.size >= this.maxBuckets) {
        this.prune(now);
      }
      this.buckets.set(key, {
        tokens,
        updatedAt: now,
        fullAt: now + (limit - tokens) / perMs,
      });
    }

    return {
      allowed,
      limit,
      remaining: Math.floor(tokens),
      retryAfter: allowed ? 0 : Math.ceil((1 - tokens) / perMs / 1000),
      reset: Math.ceil((limit - tokens) / perMs / 1000),
    };
  }

  private prune(now: number) {
    // a full bucket behaves exactly like a missing one
    for (const [key, bucket] of this.buckets) {
      if (bucket.fullAt <= now) this.buckets.delete(key);
    }
    while (this.buckets.size >= this.maxBuckets) {
      const oldest = this.buckets.keys().next();
      if (oldest.done) break;
      this.buckets.delete(oldest.value);
    }
  }
}

type RateLimits = Record<RateLimitScope, number>;

/** How long the limits are cached before the settings are read again. */
const SETTINGS_TTL_MS = 10_000;

type State = {
  limiter: RateLimiter;
  limits?: { value: Promise<RateLimits>; expiresAt: number };
};

// On `globalThis`, so route handlers, server components and the settings
// mutation share one state even if Next.js bundles this module more than once.
const globalForRateLimit = globalThis as unknown as {
  tascaRateLimit?: State;
};
const state = (globalForRateLimit.tascaRateLimit ??= {
  limiter: new RateLimiter(),
});

type SettingsDb = Parameters<typeof getSettings>[0];

function limitsOf(settings: {
  webRateLimitPerMinute: number;
  apiRateLimitPerMinute: number;
}): RateLimits {
  return {
    web: settings.webRateLimitPerMinute,
    api: settings.apiRateLimitPerMinute,
  };
}

/** The configured limits, cached for a few seconds. */
export function getRateLimits(
  database: SettingsDb,
  now = Date.now(),
): Promise<RateLimits> {
  const cached = state.limits;
  if (cached && cached.expiresAt > now) return cached.value;

  const value = getSettings(database).then(limitsOf, (error: unknown) => {
    // the request itself decides whether a broken database is fatal
    console.error("[rate-limit] Could not load the settings:", error);
    if (state.limits?.value === value) state.limits = undefined;
    return limitsOf(DEFAULT_SETTINGS);
  });
  state.limits = { value, expiresAt: now + SETTINGS_TTL_MS };
  return value;
}

/** Applies changed settings right away instead of after the cache expires. */
export function invalidateRateLimits() {
  state.limits = undefined;
}

/**
 * Counts one request of `client` (e.g. `user:4`, `key:12`, `ip:203.0.113.7`)
 * in `scope` and returns whether it is allowed.
 */
export async function consumeRateLimit(
  database: SettingsDb,
  scope: RateLimitScope,
  client: string,
): Promise<RateLimitResult> {
  const limits = await getRateLimits(database);
  return state.limiter.consume(`${scope}:${client}`, limits[scope]);
}

/** Whether `client` may send a request in `scope`, without counting one. */
export async function peekRateLimit(
  database: SettingsDb,
  scope: RateLimitScope,
  client: string,
): Promise<RateLimitResult> {
  const limits = await getRateLimits(database);
  return state.limiter.peek(`${scope}:${client}`, limits[scope]);
}

/** Rate limit client id of an IP address (or of requests without one). */
export function ipClient(ip: string | null) {
  return `ip:${ip ?? "unknown"}`;
}

/**
 * `RateLimit-*` headers (IETF draft) of a result, plus `Retry-After` when the
 * request was rejected. Empty when the scope is not limited.
 */
export function rateLimitHeaders(
  result: RateLimitResult,
): Record<string, string> {
  if (result.limit === 0) return {};
  return {
    "RateLimit-Limit": String(result.limit),
    "RateLimit-Remaining": String(result.remaining),
    "RateLimit-Reset": String(result.reset),
    ...(!result.allowed && { "Retry-After": String(result.retryAfter) }),
  };
}

/** Test helper. */
export function resetRateLimits() {
  state.limiter.clear();
  state.limits = undefined;
}
