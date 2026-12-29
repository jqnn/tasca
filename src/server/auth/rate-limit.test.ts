import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  clearLoginRateLimits,
  getClientIp,
  isLoginRateLimited,
  LOGIN_RATE_LIMIT,
  loginRateLimitKey,
  recordFailedLogin,
  resetAllFailedLogins,
  resetFailedLogins,
} from "~/server/auth/rate-limit";

beforeEach(() => clearLoginRateLimits());

describe("login rate limit", () => {
  it("blocks after the maximum number of failures within the window", () => {
    const key = loginRateLimitKey("Alice", "10.0.0.1");
    const now = 1_000;
    for (let i = 0; i < LOGIN_RATE_LIMIT.maxFailures - 1; i++) {
      recordFailedLogin(key, now);
    }
    expect(isLoginRateLimited(key, now)).toBe(false);
    recordFailedLogin(key, now);
    expect(isLoginRateLimited(key, now)).toBe(true);
    expect(
      isLoginRateLimited(loginRateLimitKey("alice", "10.0.0.1"), now),
    ).toBe(true);
    expect(
      isLoginRateLimited(loginRateLimitKey("alice", "10.0.0.2"), now),
    ).toBe(false);
    expect(isLoginRateLimited(key, now + LOGIN_RATE_LIMIT.windowMs)).toBe(
      false,
    );
  });

  it("resets after a successful login", () => {
    const key = loginRateLimitKey("bob", null);
    for (let i = 0; i < LOGIN_RATE_LIMIT.maxFailures; i++)
      recordFailedLogin(key);
    resetFailedLogins(key);
    expect(isLoginRateLimited(key)).toBe(false);
  });

  it("unlocks a user on every address, and nobody else", () => {
    const keys = ["10.0.0.1", null].map((ip) => loginRateLimitKey("Bob", ip));
    const other = loginRateLimitKey("bobby", "10.0.0.1");
    for (const key of [...keys, other]) {
      for (let i = 0; i < LOGIN_RATE_LIMIT.maxFailures; i++) {
        recordFailedLogin(key);
      }
    }
    resetAllFailedLogins("BOB");
    expect(keys.map((key) => isLoginRateLimited(key))).toEqual([false, false]);
    expect(isLoginRateLimited(other)).toBe(true);
  });

  it("reads the client IP from proxy headers", () => {
    expect(
      getClientIp(
        new Request("http://x", {
          headers: { "x-forwarded-for": "203.0.113.7, 10.0.0.1" },
        }),
      ),
    ).toBe("203.0.113.7");
    expect(
      getClientIp(
        new Request("http://x", { headers: { "x-real-ip": "198.51.100.2" } }),
      ),
    ).toBe("198.51.100.2");
    expect(getClientIp(new Request("http://x"))).toBeNull();
    expect(getClientIp(undefined)).toBeNull();
  });
});
