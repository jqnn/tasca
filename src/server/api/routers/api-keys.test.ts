import { describe, expect, it } from "vitest";
import { createCaller } from "~/server/api/root";
import { API_KEYS_PER_USER_MAX } from "~/lib/validators";
import { hashApiKey } from "~/server/api-keys";
import {
  createMockDb,
  createTestCaller,
  makeSession,
  stubUser,
} from "~/test/trpc";

const row = {
  id: 3,
  name: "CI",
  prefix: "tasca_abcdefgh",
  createdAt: new Date("2026-12-13T10:00:00Z"),
  lastUsedAt: null,
  expiresAt: null,
};

function setup() {
  const { caller, db } = createTestCaller({
    session: makeSession({ id: "1" }),
  });
  stubUser(db, { id: 1 });
  return { caller, db };
}

describe("apiKeys router", () => {
  it("lists only the caller's keys, without their hashes", async () => {
    const { caller, db } = setup();
    db.apiKey.findMany.mockResolvedValue([row] as never);
    await caller.apiKeys.findAll();
    const args = db.apiKey.findMany.mock.calls[0]![0]!;
    expect(args.where).toEqual({ userId: 1 });
    expect(args.select).not.toHaveProperty("keyHash");
  });

  it("creates a key, stores its hash and returns the key once", async () => {
    const { caller, db } = setup();
    db.apiKey.count.mockResolvedValue(0);
    db.apiKey.create.mockResolvedValue(row as never);

    const created = await caller.apiKeys.create({
      name: " CI ",
      expiresInDays: 30,
    });

    expect(created.key).toMatch(/^tasca_/);
    const { data } = db.apiKey.create.mock.calls[0]![0];
    expect(data).toMatchObject({ name: "CI", userId: 1 });
    expect(data.keyHash).toBe(hashApiKey(created.key));
    expect(data.prefix).toBe(created.key.slice(0, 14));
    expect(data.expiresAt).toBeInstanceOf(Date);
    expect(JSON.stringify(data)).not.toContain(created.key);
    expect(db.auditLog.create.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({
        data: expect.objectContaining({ action: "API_KEY_CREATED" }) as never,
      }),
    );
  });

  it("limits the number of keys per user", async () => {
    const { caller, db } = setup();
    db.apiKey.count.mockResolvedValue(API_KEYS_PER_USER_MAX);
    await expect(
      caller.apiKeys.create({ name: "one more", expiresInDays: null }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(db.apiKey.create.mock.calls).toHaveLength(0);
  });

  it("deletes only the caller's own keys", async () => {
    const { caller, db } = setup();
    db.apiKey.findFirst.mockResolvedValue(null);
    await expect(caller.apiKeys.delete({ id: 3 })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(db.apiKey.findFirst.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({ where: { id: 3, userId: 1 } }),
    );
    expect(db.apiKey.delete.mock.calls).toHaveLength(0);

    db.apiKey.findFirst.mockResolvedValue(row as never);
    await caller.apiKeys.delete({ id: 3 });
    expect(db.apiKey.delete.mock.calls[0]?.[0]).toEqual({ where: { id: 3 } });
  });

  it("cannot be used with an API key", async () => {
    const db = createMockDb();
    stubUser(db, { id: 1 });
    const caller = createCaller({
      db,
      session: makeSession({ id: "1" }),
      headers: new Headers(),
      apiKeyId: 9,
    });
    await expect(caller.apiKeys.findAll()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(
      caller.apiKeys.create({ name: "escalate", expiresInDays: null }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.apiKey.create.mock.calls).toHaveLength(0);
  });
});
