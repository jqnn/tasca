import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  historyDay,
  historyName,
  recordProcessEvent,
} from "~/server/process-history";

type Tx = Parameters<typeof recordProcessEvent>[0];
type Event = Parameters<typeof recordProcessEvent>[1];

const NOW = new Date("2026-12-16T10:00:00Z");
const minutes = (count: number) => new Date(NOW.getTime() + count * 60_000);

const events = {
  findFirst: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
};
const tx = { processEvent: events } as unknown as Tx;

const change: Event = {
  instanceId: 57,
  userId: 4,
  type: "FIELD_CHANGED",
  target: { id: 402, name: "Hostname" },
  oldValue: "",
  newValue: "srv",
};
/** The entry `change` left behind. */
const stored = {
  id: 9,
  instanceId: 57,
  userId: 4,
  type: "FIELD_CHANGED",
  targetId: 402,
  targetName: "Hostname",
  oldValue: null,
  newValue: "srv",
  createdAt: NOW,
};

beforeEach(() => {
  vi.resetAllMocks();
  events.findFirst.mockResolvedValue(null);
});

describe("recordProcessEvent", () => {
  it("stores what changed, by whom and when", async () => {
    await recordProcessEvent(tx, change, NOW);
    expect(events.create).toHaveBeenCalledWith({
      data: {
        instanceId: 57,
        userId: 4,
        type: "FIELD_CHANGED",
        targetId: 402,
        targetName: "Hostname",
        oldValue: null,
        newValue: "srv",
        createdAt: NOW,
      },
    });
  });

  it("leaves out edits that change nothing", async () => {
    await recordProcessEvent(tx, { ...change, newValue: "  " }, NOW);
    expect(events.create).not.toHaveBeenCalled();
  });

  it("merges quick edits of the same value", async () => {
    events.findFirst.mockResolvedValue(stored);
    await recordProcessEvent(
      tx,
      { ...change, oldValue: "srv", newValue: "srv-01" },
      minutes(4),
    );
    expect(events.update).toHaveBeenCalledWith({
      where: { id: 9 },
      data: {
        newValue: "srv-01",
        targetName: "Hostname",
        createdAt: minutes(4),
      },
    });
    expect(events.create).not.toHaveBeenCalled();
  });

  it("forgets an edit that was undone at once", async () => {
    events.findFirst.mockResolvedValue(stored);
    await recordProcessEvent(
      tx,
      { ...change, oldValue: "srv", newValue: "" },
      minutes(1),
    );
    expect(events.delete).toHaveBeenCalledWith({ where: { id: 9 } });
    expect(events.create).not.toHaveBeenCalled();
  });

  it.each([
    ["later", stored, minutes(6)],
    ["by someone else", { ...stored, userId: 5 }, minutes(1)],
    ["of another field", { ...stored, targetId: 403 }, minutes(1)],
    ["after something else", { ...stored, type: "STEP_COMPLETED" }, minutes(1)],
  ])("adds an entry for an edit %s", async (_, last, now) => {
    events.findFirst.mockResolvedValue(last);
    await recordProcessEvent(
      tx,
      { ...change, oldValue: "srv", newValue: "srv-01" },
      now,
    );
    expect(events.create).toHaveBeenCalledTimes(1);
    expect(events.update).not.toHaveBeenCalled();
  });

  it("never merges what is no edit", async () => {
    events.findFirst.mockResolvedValue({ ...stored, type: "STEP_COMPLETED" });
    await recordProcessEvent(
      tx,
      { ...change, type: "STEP_COMPLETED", oldValue: null, newValue: null },
      minutes(1),
    );
    expect(events.create).toHaveBeenCalledTimes(1);
    expect(events.findFirst).not.toHaveBeenCalled();
  });
});

describe("history values", () => {
  it("are readable without the database", () => {
    expect(historyName({ userName: "erika", displayName: "Erika M." })).toBe(
      "Erika M.",
    );
    expect(historyName({ userName: "erika", displayName: null })).toBe("erika");
    expect(historyName(null)).toBeNull();
    expect(historyDay(new Date("2027-01-15T00:00:00Z"))).toBe("2027-01-15");
    expect(historyDay(null)).toBeNull();
  });
});
