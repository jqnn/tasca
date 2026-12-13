import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, settingsSchema } from "~/lib/settings";
import {
  consumeRateLimit,
  getRateLimits,
  invalidateRateLimits,
  peekRateLimit,
  rateLimitHeaders,
  RateLimiter,
  resetRateLimits,
} from "~/server/rate-limit";

const MINUTE = 60_000;

describe("RateLimiter", () => {
  it("allows a burst up to the limit, then rejects", () => {
    const limiter = new RateLimiter();
    for (let i = 0; i < 5; i++) {
      expect(limiter.consume("a", 5, 0)).toMatchObject({
        allowed: true,
        remaining: 4 - i,
      });
    }
    const rejected = limiter.consume("a", 5, 0);
    expect(rejected).toMatchObject({ allowed: false, remaining: 0 });
    // one request refills every 12 seconds at 5 per minute
    expect(rejected.retryAfter).toBe(12);
    expect(rejected.reset).toBe(60);

    // other clients are not affected
    expect(limiter.consume("b", 5, 0).allowed).toBe(true);
  });

  it("refills continuously", () => {
    const limiter = new RateLimiter();
    for (let i = 0; i < 6; i++) limiter.consume("a", 6, 0);
    expect(limiter.consume("a", 6, 9_000).allowed).toBe(false);
    expect(limiter.consume("a", 6, 10_000).allowed).toBe(true);
    expect(limiter.consume("a", 6, 10_000).allowed).toBe(false);
    expect(limiter.consume("a", 6, 10_000 + MINUTE)).toMatchObject({
      allowed: true,
      remaining: 5,
    });
  });

  it("peeks without counting", () => {
    const limiter = new RateLimiter();
    limiter.consume("a", 2, 0);
    expect(limiter.peek("a", 2, 0)).toMatchObject({
      allowed: true,
      remaining: 1,
    });
    limiter.consume("a", 2, 0);
    expect(limiter.peek("a", 2, 0).allowed).toBe(false);
    expect(limiter.peek("unknown", 2, 0).remaining).toBe(2);
    expect(limiter.size).toBe(1);
  });

  it("applies a lowered limit right away", () => {
    const limiter = new RateLimiter();
    limiter.consume("a", 100, 0);
    // the 99 left are capped at the new limit
    expect(limiter.consume("a", 2, 0).remaining).toBe(1);
    expect(limiter.consume("a", 2, 0).allowed).toBe(true);
    expect(limiter.consume("a", 2, 0).allowed).toBe(false);
  });

  it("does not limit with 0", () => {
    const limiter = new RateLimiter();
    for (let i = 0; i < 1_000; i++) {
      expect(limiter.consume("a", 0, 0).allowed).toBe(true);
    }
    expect(limiter.size).toBe(0);
  });

  it("keeps the number of buckets bounded", () => {
    const limiter = new RateLimiter(3);
    for (const key of ["a", "b", "c"]) limiter.consume(key, 10, 0);
    limiter.consume("a", 10, 0); // now the most recently used
    limiter.consume("d", 10, 0);
    expect(limiter.size).toBe(3);
    // "b" was the least recently used and starts over
    expect(limiter.peek("b", 10, 0).remaining).toBe(10);
    expect(limiter.peek("a", 10, 0).remaining).toBe(8);

    // full buckets are dropped first
    limiter.consume("e", 10, MINUTE);
    expect(limiter.size).toBe(1);
  });
});

function settingsDb(rows: { key: string; value: unknown }[]) {
  const findMany = vi.fn(async () => rows);
  return {
    db: { setting: { findMany } } as unknown as Parameters<
      typeof getRateLimits
    >[0],
    findMany,
  };
}

describe("rate limit settings", () => {
  beforeEach(() => resetRateLimits());

  it("reads the limits from the settings and caches them", async () => {
    const { db, findMany } = settingsDb([
      { key: "apiRateLimitPerMinute", value: 2 },
    ]);
    await expect(getRateLimits(db)).resolves.toEqual({
      web: DEFAULT_SETTINGS.webRateLimitPerMinute,
      api: 2,
    });
    await getRateLimits(db);
    expect(findMany).toHaveBeenCalledOnce();

    invalidateRateLimits();
    await getRateLimits(db);
    expect(findMany).toHaveBeenCalledTimes(2);
  });

  it("limits each scope and client separately", async () => {
    const { db } = settingsDb([{ key: "apiRateLimitPerMinute", value: 2 }]);
    await consumeRateLimit(db, "api", "key:1");
    await consumeRateLimit(db, "api", "key:1");
    expect((await peekRateLimit(db, "api", "key:1")).allowed).toBe(false);
    expect((await consumeRateLimit(db, "api", "key:1")).allowed).toBe(false);
    expect((await consumeRateLimit(db, "api", "key:2")).allowed).toBe(true);
    expect((await consumeRateLimit(db, "web", "key:1")).allowed).toBe(true);
  });

  it("falls back to the defaults when the settings cannot be read", async () => {
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const db = {
      setting: { findMany: vi.fn(async () => Promise.reject(new Error("x"))) },
    } as unknown as Parameters<typeof getRateLimits>[0];
    await expect(getRateLimits(db)).resolves.toEqual({
      web: DEFAULT_SETTINGS.webRateLimitPerMinute,
      api: DEFAULT_SETTINGS.apiRateLimitPerMinute,
    });
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});

describe("rateLimitHeaders", () => {
  it("describes the limit, with Retry-After only when rejected", () => {
    const limiter = new RateLimiter();
    expect(rateLimitHeaders(limiter.consume("a", 1, 0))).toEqual({
      "RateLimit-Limit": "1",
      "RateLimit-Remaining": "0",
      "RateLimit-Reset": "60",
    });
    expect(rateLimitHeaders(limiter.consume("a", 1, 0))).toMatchObject({
      "Retry-After": "60",
    });
    expect(rateLimitHeaders(limiter.consume("a", 0, 0))).toEqual({});
  });
});

describe("rate limit setting validation", () => {
  const parse =
    (key: "webRateLimitPerMinute" | "apiRateLimitPerMinute") =>
    (value: number) =>
      settingsSchema.shape[key].safeParse(value).success;

  it("keeps the website usable for administrators", () => {
    const web = parse("webRateLimitPerMinute");
    expect(web(0)).toBe(true);
    expect(web(1)).toBe(false);
    expect(web(59)).toBe(false);
    expect(web(60)).toBe(true);
  });

  it("allows any API limit", () => {
    const api = parse("apiRateLimitPerMinute");
    expect(api(0)).toBe(true);
    expect(api(1)).toBe(true);
    expect(api(-1)).toBe(false);
    expect(api(1.5)).toBe(false);
  });
});
