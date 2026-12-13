import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMockDb, createTestCaller } from "~/test/router-helpers";

vi.mock("~/server/auth", () => ({ auth: vi.fn() }));
vi.mock("~/server/db", () => ({ db: {} }));

const models = {
  template: ["findUnique"],
  processSchedule: ["findUnique", "findMany", "count", "create", "update"],
  auditLog: ["create"],
  team: ["findUnique"],
  user: ["findUnique"],
};

const day = (value: string) => new Date(`${value}T00:00:00Z`);

let mock: ReturnType<typeof createMockDb>;

beforeEach(() => {
  // noon local time on 13 December 2026
  vi.useFakeTimers({ now: new Date(2026, 11, 13, 12, 0), toFake: ["Date"] });
  mock = createMockDb(models);
  mock.db.processSchedule!.findUnique!.mockResolvedValue({
    template: { teamId: 7 },
  });
  const saved = { id: 4, frequency: "MONTHLY", template: { name: "Backup" } };
  mock.db.processSchedule!.create!.mockResolvedValue(saved);
  mock.db.processSchedule!.update!.mockResolvedValue(saved);
  mock.db.processSchedule!.count!.mockResolvedValue(0);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("processSchedule.create", () => {
  it("stores the rule and the first run day", async () => {
    await createTestCaller(mock).processSchedule.create({
      templateId: 11,
      frequency: "MONTHLY",
      interval: 1,
      dayOfMonth: 1,
      // ignored for monthly schedules
      weekday: 3,
      startDate: "2026-12-13",
    });

    expect(mock.db.processSchedule!.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          templateId: 11,
          createdById: 1,
          frequency: "MONTHLY",
          interval: 1,
          weekday: null,
          dayOfMonth: 1,
          month: null,
          startDate: day("2026-12-13"),
          nextRunOn: day("2027-01-01"),
        },
      }),
    );
  });

  it("runs today when today is an occurrence", async () => {
    await createTestCaller(mock).processSchedule.create({
      templateId: 11,
      frequency: "DAILY",
      interval: 1,
      startDate: "2026-12-01",
    });

    expect(mock.db.processSchedule!.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          nextRunOn: day("2026-12-13"),
        }) as unknown,
      }),
    );
  });

  it("requires the fields the frequency needs", async () => {
    await expect(
      createTestCaller(mock).processSchedule.create({
        templateId: 11,
        frequency: "WEEKLY",
        interval: 1,
        startDate: "2026-12-13",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      createTestCaller(mock).processSchedule.create({
        templateId: 11,
        frequency: "YEARLY",
        interval: 1,
        dayOfMonth: 1,
        startDate: "2026-12-13",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mock.db.processSchedule!.create).not.toHaveBeenCalled();
  });

  it("limits the schedules per template", async () => {
    mock.db.processSchedule!.count!.mockResolvedValue(20);

    await expect(
      createTestCaller(mock).processSchedule.create({
        templateId: 11,
        frequency: "DAILY",
        interval: 1,
        startDate: "2026-12-13",
      }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(mock.db.processSchedule!.create).not.toHaveBeenCalled();
  });
});

describe("processSchedule.setActive", () => {
  it("resumes from today without catching up", async () => {
    mock.db
      .processSchedule!.findUnique!.mockResolvedValueOnce({
        template: { teamId: 7 },
      })
      .mockResolvedValueOnce({
        id: 4,
        active: false,
        frequency: "WEEKLY",
        interval: 1,
        weekday: 1,
        dayOfMonth: null,
        month: null,
        startDate: day("2026-01-01"),
        nextRunOn: day("2026-06-01"),
      });

    await createTestCaller(mock).processSchedule.setActive({
      id: 4,
      active: true,
    });

    // 13 December 2026 is a Sunday; the next Monday is the 14th
    expect(mock.db.processSchedule!.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { active: true, nextRunOn: day("2026-12-14") },
      }),
    );
  });

  it("keeps the next run when pausing", async () => {
    mock.db
      .processSchedule!.findUnique!.mockResolvedValueOnce({
        template: { teamId: 7 },
      })
      .mockResolvedValueOnce({ id: 4, active: true });

    await createTestCaller(mock).processSchedule.setActive({
      id: 4,
      active: false,
    });

    expect(mock.db.processSchedule!.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { active: false } }),
    );
  });
});
