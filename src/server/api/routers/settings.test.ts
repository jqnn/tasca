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
