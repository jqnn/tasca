import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMockDb, createTestCaller } from "~/test/router-helpers";

vi.mock("~/server/auth", () => ({ auth: vi.fn() }));
vi.mock("~/server/db", () => ({ db: {} }));

const models = {
  template: ["findUnique"],
  templateField: ["findMany"],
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
  it("rejects schedules for a deactivated template", async () => {
    mock.db.template!.findUnique!.mockResolvedValue({
      teamId: 7,
      active: false,
    });

    await expect(
      createTestCaller(mock).processSchedule.create({
        templateId: 11,
        frequency: "MONTHLY",
        interval: 1,
        dayOfMonth: 1,
        startDate: "2026-12-13",
      }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(mock.db.processSchedule!.create).not.toHaveBeenCalled();
  });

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
          assigneeId: null,
          dueAfterDays: null,
          FieldValue: { create: [] },
        },
      }),
    );
  });

  describe("fixed field values", () => {
    const daily = {
      templateId: 11,
      frequency: "DAILY" as const,
      interval: 1,
      startDate: "2026-12-13",
    };

    beforeEach(() => {
      mock.db.templateField!.findMany!.mockResolvedValue([
        { id: 1, label: "Server", fieldType: "TEXT", options: null },
        { id: 2, label: "Size", fieldType: "NUMBER", options: null },
      ]);
    });

    it("stores the ones that are filled", async () => {
      await createTestCaller(mock).processSchedule.create({
        ...daily,
        values: [
          { fieldId: 1, value: "srv-01" },
          { fieldId: 2, value: "" },
        ],
      });

      expect(mock.db.processSchedule!.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            FieldValue: { create: [{ fieldId: 1, value: "srv-01" }] },
          }) as unknown,
        }),
      );
    });

    it("rejects values the template's fields do not accept", async () => {
      for (const values of [
        [{ fieldId: 2, value: "many" }],
        // belongs to another template
        [{ fieldId: 9, value: "srv-01" }],
      ]) {
        await expect(
          createTestCaller(mock).processSchedule.create({ ...daily, values }),
        ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      }
      expect(mock.db.processSchedule!.create).not.toHaveBeenCalled();
    });
  });

  it("stores the assignee and the due date offset", async () => {
    await createTestCaller(mock).processSchedule.create({
      templateId: 11,
      frequency: "DAILY",
      interval: 1,
      startDate: "2026-12-13",
      assigneeId: 5,
      dueAfterDays: 3,
    });

    expect(mock.db.processSchedule!.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          assigneeId: 5,
          dueAfterDays: 3,
        }) as unknown,
      }),
    );
  });

  it("rejects an assignee outside the team", async () => {
    mock.db
      .teamMember!.findUnique!.mockResolvedValueOnce({ role: "OWNER" })
      .mockResolvedValueOnce(null);

    await expect(
      createTestCaller(mock).processSchedule.create({
        templateId: 11,
        frequency: "DAILY",
        interval: 1,
        startDate: "2026-12-13",
        assigneeId: 5,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mock.db.processSchedule!.create).not.toHaveBeenCalled();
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

describe("processSchedule.update", () => {
  const current = {
    id: 4,
    active: true,
    frequency: "MONTHLY",
    interval: 1,
    weekday: null,
    dayOfMonth: 1,
    month: null,
    startDate: day("2026-12-13"),
    nextRunOn: day("2027-01-01"),
  };

  beforeEach(() => {
    mock.db
      .processSchedule!.findUnique!.mockResolvedValueOnce({
        template: { teamId: 7 },
      })
      .mockResolvedValueOnce(current);
  });

  it("keeps the next run when only the assignee changes", async () => {
    await createTestCaller(mock).processSchedule.update({
      id: 4,
      frequency: "MONTHLY",
      interval: 1,
      dayOfMonth: 1,
      startDate: "2026-12-13",
      assigneeId: 5,
      dueAfterDays: null,
    });

    expect(mock.db.processSchedule!.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { assigneeId: 5, dueAfterDays: null },
      }),
    );
  });

  it("replaces the fixed values as a whole", async () => {
    mock.db.templateField!.findMany!.mockResolvedValue([
      { id: 1, label: "Server", fieldType: "TEXT", options: null },
    ]);

    await createTestCaller(mock).processSchedule.update({
      id: 4,
      frequency: "MONTHLY",
      interval: 1,
      dayOfMonth: 1,
      startDate: "2026-12-13",
      values: [{ fieldId: 1, value: "srv-02" }],
    });

    expect(mock.db.processSchedule!.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          FieldValue: {
            deleteMany: {},
            create: [{ fieldId: 1, value: "srv-02" }],
          },
        },
      }),
    );
  });

  it("moves the next run when the rule changes", async () => {
    await createTestCaller(mock).processSchedule.update({
      id: 4,
      frequency: "MONTHLY",
      interval: 1,
      dayOfMonth: 15,
      startDate: "2026-12-13",
    });

    expect(mock.db.processSchedule!.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          dayOfMonth: 15,
          nextRunOn: day("2026-12-15"),
        }) as unknown,
      }),
    );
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

  describe("a paused daily schedule", () => {
    async function resume(nextRunOn: string) {
      mock.db
        .processSchedule!.findUnique!.mockResolvedValueOnce({
          template: { teamId: 7 },
        })
        .mockResolvedValueOnce({
          id: 4,
          active: false,
          frequency: "DAILY",
          interval: 1,
          weekday: null,
          dayOfMonth: null,
          month: null,
          startDate: day("2026-12-01"),
          nextRunOn: day(nextRunOn),
        });

      await createTestCaller(mock).processSchedule.setActive({
        id: 4,
        active: true,
      });
    }

    it("does not run again on a day it already ran", async () => {
      // today's process was started, so the next run had moved to tomorrow
      await resume("2026-12-14");

      expect(mock.db.processSchedule!.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { active: true, nextRunOn: day("2026-12-14") },
        }),
      );
    });

    it("skips the days it was paused", async () => {
      await resume("2026-12-10");

      expect(mock.db.processSchedule!.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { active: true, nextRunOn: day("2026-12-13") },
        }),
      );
    });

    it("still runs today when today's process was not started", async () => {
      await resume("2026-12-13");

      expect(mock.db.processSchedule!.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { active: true, nextRunOn: day("2026-12-13") },
        }),
      );
    });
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
