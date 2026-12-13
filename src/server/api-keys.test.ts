import { describe, expect, it } from "vitest";
import {
  API_KEY_TOUCH_INTERVAL_MS,
  apiKeyExpiry,
  authenticateApiKey,
  generateApiKey,
  hashApiKey,
  readApiKey,
} from "~/server/api-keys";
import { createMockDb } from "~/test/trpc";

const user = { id: 4, role: "USER", userName: "j.doe", displayName: null };
const storedUser = { ...user, active: true };

describe("API keys", () => {
  it("generates unique, prefixed keys and stores only their hash", () => {
    const first = generateApiKey();
    const second = generateApiKey();
    expect(first.key).toMatch(/^tasca_[A-Za-z0-9_-]{43}$/);
    expect(first.key).not.toBe(second.key);
    expect(first.prefix).toBe(first.key.slice(0, 14));
    expect(first.keyHash).toBe(hashApiKey(first.key));
    expect(first.keyHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("computes the expiry from a number of days", () => {
    const now = Date.UTC(2026, 11, 13);
    expect(apiKeyExpiry(null, now)).toBeNull();
    expect(apiKeyExpiry(30, now)?.toISOString()).toBe(
      "2027-01-12T00:00:00.000Z",
    );
  });

  it("reads the key from the Authorization or X-API-Key header", () => {
    expect(readApiKey(new Headers())).toBeNull();
    expect(readApiKey(new Headers({ authorization: "Bearer tasca_abc" }))).toBe(
      "tasca_abc",
    );
    expect(
      readApiKey(new Headers({ authorization: "bearer   tasca_abc " })),
    ).toBe("tasca_abc");
    expect(readApiKey(new Headers({ "x-api-key": " tasca_abc " }))).toBe(
      "tasca_abc",
    );
    // another scheme counts as a (wrong) key, not as a missing one
    expect(
      readApiKey(new Headers({ authorization: "Basic Zm9vOmJhcg==" })),
    ).toBe("");
  });

  describe("authenticateApiKey", () => {
    const { key } = generateApiKey();
    const now = new Date("2026-12-13T12:00:00Z");

    it("rejects malformed keys without a database lookup", async () => {
      const db = createMockDb();
      expect(await authenticateApiKey(db, "tasca_short", now)).toBeNull();
      expect(await authenticateApiKey(db, "", now)).toBeNull();
      expect(db.apiKey.findUnique.mock.calls).toHaveLength(0);
    });

    it("looks the key up by its hash", async () => {
      const db = createMockDb();
      db.apiKey.findUnique.mockResolvedValue(null);
      expect(await authenticateApiKey(db, key, now)).toBeNull();
      expect(db.apiKey.findUnique.mock.calls[0]?.[0]).toEqual(
        expect.objectContaining({ where: { keyHash: hashApiKey(key) } }),
      );
    });

    it("rejects expired keys", async () => {
      const db = createMockDb();
      db.apiKey.findUnique.mockResolvedValue({
        id: 1,
        expiresAt: new Date(now.getTime() - 1),
        lastUsedAt: null,
        user: storedUser,
      } as never);
      expect(await authenticateApiKey(db, key, now)).toBeNull();
      expect(db.apiKey.update.mock.calls).toHaveLength(0);
    });

    it("rejects keys of deactivated users", async () => {
      const db = createMockDb();
      db.apiKey.findUnique.mockResolvedValue({
        id: 1,
        expiresAt: null,
        lastUsedAt: null,
        user: { ...storedUser, active: false },
      } as never);
      expect(await authenticateApiKey(db, key, now)).toBeNull();
      expect(db.apiKey.update.mock.calls).toHaveLength(0);
    });

    it("returns the user and records the use at most once a minute", async () => {
      const db = createMockDb();
      db.apiKey.findUnique.mockResolvedValue({
        id: 1,
        expiresAt: new Date(now.getTime() + 1000),
        lastUsedAt: new Date(now.getTime() - API_KEY_TOUCH_INTERVAL_MS),
        user: storedUser,
      } as never);
      db.apiKey.update.mockResolvedValue({} as never);

      expect(await authenticateApiKey(db, key, now)).toEqual({
        apiKeyId: 1,
        user,
      });
      expect(db.apiKey.update.mock.calls[0]?.[0]).toEqual({
        where: { id: 1 },
        data: { lastUsedAt: now },
      });

      db.apiKey.update.mockClear();
      db.apiKey.findUnique.mockResolvedValue({
        id: 1,
        expiresAt: null,
        lastUsedAt: new Date(now.getTime() - 1000),
        user: storedUser,
      } as never);
      expect(await authenticateApiKey(db, key, now)).not.toBeNull();
      expect(db.apiKey.update.mock.calls).toHaveLength(0);
    });

    it("does not fail the request when recording the use fails", async () => {
      const db = createMockDb();
      db.apiKey.findUnique.mockResolvedValue({
        id: 1,
        expiresAt: null,
        lastUsedAt: null,
        user: storedUser,
      } as never);
      db.apiKey.update.mockRejectedValue(new Error("db down"));
      expect(await authenticateApiKey(db, key, now)).not.toBeNull();
    });
  });
});
