import { describe, expect, it, vi } from "vitest";
import type { db as appDb } from "~/server/db";
import { runProcessSchedules } from "~/server/process-schedules";

const day = (value: string) => new Date(`${value}T00:00:00Z`);

type Schedule = {
  id: number;
  templateId: number;
  frequency: "MONTHLY";
  interval: number;
  weekday: null;
  dayOfMonth: number;
  month: null;
  startDate: Date;
  nextRunOn: Date;
  active: boolean;
  createdById: number | null;
  assigneeId: number | null;
  dueAfterDays: number | null;
  template: { teamId: number };
};

function schedule(overrides: Partial<Schedule> = {}): Schedule {
  return {
    id: 1,
    templateId: 11,
    frequency: "MONTHLY",
    interval: 1,
    weekday: null,
    dayOfMonth: 1,
    month: null,
    startDate: day("2027-01-01"),
    nextRunOn: day("2027-02-01"),
    active: true,
    createdById: 3,
    assigneeId: null,
    dueAfterDays: null,
    template: { teamId: 7 },
    ...overrides,
  };
}

function createDb(
  due: Schedule[],
  { claimed = 1, member = true }: { claimed?: number; member?: boolean } = {},
) {
  let nextFieldId = 100;
  const tx = {
    teamMember: {
      findUnique: vi.fn(async () => (member ? { role: "MEMBER" } : null)),
    },
    processSchedule: {
      updateMany: vi.fn(async () => ({ count: claimed })),
    },
    template: {
      findUnique: vi.fn(async () => ({
        id: 11,
        teamId: 7,
        name: "Backup check",
        needsSignature: false,
        version: 4,
        active: true,
        TemplateField: [
          {
            id: 1,
            label: "Size",
            placeHolder: "GB",
            fieldType: "NUMBER",
            options: null,
            required: true,
            defaultValue: null,
            order: 0,
          },
        ],
        TemplateTask: [
          {
            id: 2,
            task: "Check",
            description: "",
            order: 0,
            conditionFieldId: null,
            conditionValues: null,
            assigneeId: null,
            dueAfterDays: null,
          },
          {
            id: 3,
            task: "Report",
            description: "Mail it",
            order: 1,
            conditionFieldId: null,
            conditionValues: null,
            assigneeId: null,
            dueAfterDays: 2,
          },
        ],
      })),
    },
    instanceTemplate: {
      create: vi.fn(async () => ({ id: 99, teamId: 7 })),
    },
    instanceField: { create: vi.fn(async () => ({ id: nextFieldId++ })) },
    instanceTask: { createMany: vi.fn(async () => ({ count: 2 })) },
    signature: { create: vi.fn() },
    processScheduleValue: {
      findMany: vi.fn(async () => [{ fieldId: 1, value: "512" }]),
    },
    processEvent: { create: vi.fn(async () => ({})) },
  };
  const db = {
    processSchedule: { findMany: vi.fn(async () => due) },
    auditLog: { create: vi.fn(async () => ({})) },
    team: { findUnique: vi.fn(async () => ({ name: "IT" })) },
    user: { findUnique: vi.fn() },
    $transaction: vi.fn(async (fn: (client: typeof tx) => Promise<unknown>) =>
      fn(tx),
    ),
  };
  return { db, tx, client: db as unknown as typeof appDb };
}

// noon, so the local calendar day is the same in every time zone used in CI
const NOW = new Date(2027, 1, 1, 12, 0);

describe("runProcessSchedules", () => {
  it("only loads active schedules that are due today", async () => {
    const { db, client } = createDb([]);
    await runProcessSchedules(client, NOW);

    expect(db.processSchedule.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          active: true,
          nextRunOn: { lte: day("2027-02-01") },
          template: { active: true },
        },
      }),
    );
  });

  it("starts a process and moves the schedule to the next occurrence", async () => {
    const { db, tx, client } = createDb([schedule()]);

    await expect(runProcessSchedules(client, NOW)).resolves.toBe(1);

    expect(tx.processSchedule.updateMany).toHaveBeenCalledWith({
      where: { id: 1, active: true, nextRunOn: day("2027-02-01") },
      data: { nextRunOn: day("2027-03-01"), lastRunAt: NOW },
    });
    expect(tx.instanceTemplate.create).toHaveBeenCalledWith({
      data: {
        teamId: 7,
        templateId: 11,
        templateVersion: 4,
        createdById: 3,
        scheduleId: 1,
        assigneeId: null,
        dueDate: null,
      },
    });
    expect(tx.instanceField.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        instanceId: 99,
        fieldId: 1,
        // the schedule's fixed value
        value: "512",
        label: "Size",
        fieldType: "NUMBER",
      }) as unknown,
      select: { id: true },
    });
    expect(tx.instanceTask.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          taskId: 2,
          instanceId: 99,
          title: "Check",
          order: 0,
          conditionFieldId: null,
        }),
        expect.objectContaining({
          taskId: 3,
          instanceId: 99,
          title: "Report",
          description: "Mail it",
          dueDate: day("2027-02-03"),
        }),
      ],
    });
    expect(tx.processEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        type: "SCHEDULED",
        userId: null,
        createdAt: NOW,
      }) as unknown,
    });
    expect(db.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: "PROCESS_SCHEDULED",
        actorId: null,
        targetId: 99,
        targetName: "Backup check",
        teamId: 7,
      }) as unknown,
    });
  });

  it("assigns the process and sets its due date", async () => {
    const { tx, client } = createDb([
      schedule({ assigneeId: 5, dueAfterDays: 3 }),
    ]);

    await runProcessSchedules(client, NOW);

    expect(tx.teamMember.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId_teamId: { userId: 5, teamId: 7 } },
      }),
    );
    expect(tx.instanceTemplate.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        assigneeId: 5,
        dueDate: day("2027-02-04"),
      }) as unknown,
    });
  });

  it("leaves the process unassigned when the assignee left the team", async () => {
    const { tx, client } = createDb([schedule({ assigneeId: 5 })], {
      member: false,
    });

    await runProcessSchedules(client, NOW);

    expect(tx.instanceTemplate.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ assigneeId: null }) as unknown,
    });
  });

  it("catches up on missed occurrences with a single process", async () => {
    const { tx, client } = createDb([
      schedule({ nextRunOn: day("2026-10-01") }),
    ]);

    await runProcessSchedules(client, NOW);

    expect(tx.instanceTemplate.create).toHaveBeenCalledTimes(1);
    expect(tx.processSchedule.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          nextRunOn: day("2027-03-01"),
        }) as unknown,
      }),
    );
  });

  it("does not start a process when another instance claimed it", async () => {
    const { db, tx, client } = createDb([schedule()], { claimed: 0 });

    await expect(runProcessSchedules(client, NOW)).resolves.toBe(0);

    expect(tx.instanceTemplate.create).not.toHaveBeenCalled();
    expect(db.auditLog.create).not.toHaveBeenCalled();
  });

  it("keeps going when one schedule fails", async () => {
    const { tx, client } = createDb([schedule({ id: 1 }), schedule({ id: 2 })]);
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    tx.instanceTemplate.create.mockRejectedValueOnce(new Error("boom"));

    await expect(runProcessSchedules(client, NOW)).resolves.toBe(1);

    expect(tx.instanceTemplate.create).toHaveBeenCalledTimes(2);
    expect(error).toHaveBeenCalledTimes(1);
    error.mockRestore();
  });
});
