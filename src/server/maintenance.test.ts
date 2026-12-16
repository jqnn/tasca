import { beforeEach, describe, expect, it, vi } from "vitest";
import type { db as appDb } from "~/server/db";

const notifications = vi.hoisted(() => ({
  sendDueDigests: vi.fn(async () => 0),
}));
vi.mock("~/server/notifications", () => notifications);

import { runDueDigest } from "~/server/maintenance";

function createDb(lastDay: string | null) {
  const db = {
    setting: {
      findUnique: vi.fn(async () =>
        lastDay === null ? null : { key: "state.dueDigest", value: lastDay },
      ),
      upsert: vi.fn(async () => ({})),
    },
  };
  return { db, client: db as unknown as typeof appDb };
}

beforeEach(() => {
  notifications.sendDueDigests.mockClear();
});

describe("runDueDigest", () => {
  it("runs once a day from 6 o'clock on", async () => {
    const { db, client } = createDb("2026-12-15");

    await expect(
      runDueDigest(client, new Date(2026, 11, 16, 7, 0)),
    ).resolves.toBe(true);

    expect(db.setting.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: { value: "2026-12-16" } }),
    );
    expect(notifications.sendDueDigests).toHaveBeenCalledWith(
      client,
      new Date("2026-12-16T00:00:00Z"),
    );
  });

  it("does not run twice on the same day", async () => {
    const { client } = createDb("2026-12-16");
    await expect(
      runDueDigest(client, new Date(2026, 11, 16, 9, 0)),
    ).resolves.toBe(false);
    expect(notifications.sendDueDigests).not.toHaveBeenCalled();
  });

  it("waits until the morning", async () => {
    const { client } = createDb(null);
    await expect(
      runDueDigest(client, new Date(2026, 11, 16, 3, 0)),
    ).resolves.toBe(false);
    expect(notifications.sendDueDigests).not.toHaveBeenCalled();
  });
});
