import { describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, hasGlobalRole } from "~/lib/settings";
import { getSettings, updateSettings } from "~/server/settings";

function settingsDb(rows: { key: string; value: unknown }[]) {
  const setting = {
    findMany: vi.fn(async () => rows),
    upsert: vi.fn(async (args: unknown) => args),
  };
  const $transaction = vi.fn(async (operations: Promise<unknown>[]) =>
    Promise.all(operations),
  );
  return { setting, $transaction } as unknown as Parameters<
    typeof updateSettings
  >[0] & { setting: typeof setting; $transaction: typeof $transaction };
}

describe("getSettings", () => {
  it("returns the defaults without stored values", async () => {
    await expect(getSettings(settingsDb([]))).resolves.toEqual(
      DEFAULT_SETTINGS,
    );
  });

  it("uses stored values and ignores invalid ones", async () => {
    const settings = await getSettings(
      settingsDb([
        { key: "personalTeamOnCreate", value: false },
        { key: "defaultRole", value: "NOT_A_ROLE" },
        { key: "directorySyncIntervalHours", value: 0 },
        { key: "auditRetentionDays", value: 90 },
      ]),
    );
    expect(settings).toEqual({
      ...DEFAULT_SETTINGS,
      personalTeamOnCreate: false,
      auditRetentionDays: 90,
    });
  });
});

describe("updateSettings", () => {
  it("writes only the changed keys and reports them", async () => {
    const db = settingsDb([]);
    const { changed } = await updateSettings(db, {
      ...DEFAULT_SETTINGS,
      personalTeamOnCreate: false,
    });

    expect(changed).toEqual([
      { key: "personalTeamOnCreate", from: true, to: false },
    ]);
    expect(db.setting.upsert).toHaveBeenCalledTimes(1);
    expect(db.setting.upsert).toHaveBeenCalledWith({
      where: { key: "personalTeamOnCreate" },
      create: { key: "personalTeamOnCreate", value: false },
      update: { value: false },
    });
  });

  it("writes nothing without changes", async () => {
    const db = settingsDb([]);
    const { changed } = await updateSettings(db, DEFAULT_SETTINGS);
    expect(changed).toEqual([]);
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});

describe("hasGlobalRole", () => {
  it("ranks USER < OPERATOR < ADMINISTRATOR", () => {
    expect(hasGlobalRole("USER", "USER")).toBe(true);
    expect(hasGlobalRole("USER", "OPERATOR")).toBe(false);
    expect(hasGlobalRole("OPERATOR", "OPERATOR")).toBe(true);
    expect(hasGlobalRole("ADMINISTRATOR", "OPERATOR")).toBe(true);
    expect(hasGlobalRole("OPERATOR", "ADMINISTRATOR")).toBe(false);
  });
});
