import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "~/lib/settings";
import { DEMO_RESTRICTED_MESSAGE } from "~/server/demo/config";
import { createTestCaller, makeSession, stubUser } from "~/test/trpc";

function adminCaller() {
  const { caller, db } = createTestCaller({ session: makeSession() });
  stubUser(db, { role: "ADMINISTRATOR" });
  db.setting.findMany.mockResolvedValue([]);
  db.$transaction.mockResolvedValue([] as never);
  db.auditLog.create.mockResolvedValue({} as never);
  return { caller, db };
}

afterEach(() => vi.unstubAllEnvs());

describe("settings.update", () => {
  it("lets administrators change the rate limits", async () => {
    const { caller, db } = adminCaller();
    await expect(
      caller.settings.update({
        ...DEFAULT_SETTINGS,
        apiRateLimitPerMinute: 30,
      }),
    ).resolves.toMatchObject({ apiRateLimitPerMinute: 30 });
    expect(db.$transaction.mock.calls).toHaveLength(1);
  });

  it("rejects too low website limits", async () => {
    const { caller } = adminCaller();
    await expect(
      caller.settings.update({ ...DEFAULT_SETTINGS, webRateLimitPerMinute: 5 }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  describe("in demo mode", () => {
    it("rejects changes to the rate limits", async () => {
      vi.stubEnv("DEMO", "true");
      const { caller, db } = adminCaller();
      for (const change of [
        { webRateLimitPerMinute: 0 },
        { apiRateLimitPerMinute: 10_000 },
      ]) {
        await expect(
          caller.settings.update({ ...DEFAULT_SETTINGS, ...change }),
        ).rejects.toMatchObject({
          code: "FORBIDDEN",
          message: DEMO_RESTRICTED_MESSAGE,
        });
      }
      expect(db.$transaction.mock.calls).toHaveLength(0);
    });

    it("still saves the other settings", async () => {
      vi.stubEnv("DEMO", "true");
      const { caller, db } = adminCaller();
      await caller.settings.update({
        ...DEFAULT_SETTINGS,
        personalTeamOnCreate: false,
      });
      expect(db.$transaction.mock.calls).toHaveLength(1);
    });
  });
});

describe("directory sync state", () => {
  const counts = { found: 0, created: 0, updated: 0, missing: 0, skipped: 0 };

  function syncedCaller() {
    const { caller, db } = adminCaller();
    db.setting.findUnique.mockResolvedValue({
      value: {
        startedAt: "2026-01-01T00:00:00.000Z",
        finishedAt: "2026-01-01T00:01:00.000Z",
        trigger: "manual",
        methods: [
          { ...counts, authMethodId: 2, description: "LDAP", error: "down" },
          { ...counts, authMethodId: 3, description: "AD", error: null },
          { ...counts, authMethodId: 4, description: "Deleted", error: "old" },
        ],
      },
    } as never);
    db.authMethod.findMany.mockResolvedValue([{ id: 2 }, { id: 3 }] as never);
    return { caller, db };
  }

  it("counts failed directories, but not deleted ones", async () => {
    const { caller } = syncedCaller();
    await expect(caller.settings.attention()).resolves.toEqual({
      failedDirectories: 1,
    });
  });

  it("reports nothing before the first sync", async () => {
    const { caller, db } = syncedCaller();
    db.setting.findUnique.mockResolvedValue(null);
    await expect(caller.settings.attention()).resolves.toEqual({
      failedDirectories: 0,
    });
  });

  it("leaves deleted directories out of the status", async () => {
    const { caller } = syncedCaller();
    const status = await caller.settings.status();
    expect(status.directories).toBe(2);
    expect(status.lastSync?.methods.map((m) => m.authMethodId)).toEqual([2, 3]);
    expect(status.syncProgress).toBeNull();
  });

  it("rejects syncing a directory that does not exist", async () => {
    const { caller, db } = syncedCaller();
    db.authMethod.findFirst.mockResolvedValue(null);
    await expect(
      caller.settings.syncDirectories({ authMethodId: 9 }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("is only for administrators", async () => {
    const { caller, db } = syncedCaller();
    stubUser(db, { role: "USER" });
    await expect(caller.settings.attention()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });
});
