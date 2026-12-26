import { Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import {
  assertTemplateFieldValues,
  createProcessFromTemplate,
  updateProcessToTemplate,
} from "~/server/processes";

type Tx = Parameters<typeof updateProcessToTemplate>[0];

const templateField = (id: number, overrides: object = {}) => ({
  id,
  label: `Field ${id}`,
  placeHolder: "",
  fieldType: "TEXT",
  options: null,
  required: true,
  defaultValue: null,
  order: id,
  ...overrides,
});

const templateTask = (id: number, overrides: object = {}) => ({
  id,
  task: `Step ${id}`,
  description: "",
  order: id,
  conditionFieldId: null,
  conditionValues: null,
  assigneeId: null,
  dueAfterDays: null,
  ...overrides,
});

const day = (value: string) => new Date(`${value}T00:00:00Z`);

function createTx(instance: unknown) {
  let nextFieldId = 500;
  const tx = {
    instanceTemplate: {
      findUnique: vi.fn(async () => instance),
      update: vi.fn(async () => ({})),
    },
    instanceField: {
      deleteMany: vi.fn(async () => ({ count: 0 })),
      update: vi.fn(async () => ({})),
      create: vi.fn(async () => ({ id: nextFieldId++ })),
    },
    instanceTask: {
      deleteMany: vi.fn(async () => ({ count: 0 })),
      update: vi.fn(async () => ({})),
      createMany: vi.fn(async () => ({ count: 0 })),
      findMany: vi.fn(async () => [{ id: 900 }]),
    },
    teamMember: { findMany: vi.fn(async () => [{ userId: 5 }]) },
    signature: {
      create: vi.fn(async () => ({})),
      delete: vi.fn(async () => ({})),
    },
    processEvent: { create: vi.fn(async (_: { data: object }) => ({})) },
  };
  return { tx, client: tx as unknown as Tx };
}

describe("updateProcessToTemplate", () => {
  it("returns null for an unknown process", async () => {
    const { client } = createTx(null);
    await expect(updateProcessToTemplate(client, 1, 3)).resolves.toBeNull();
  });

  it("keeps, adds and removes fields and steps like the template", async () => {
    const { tx, client } = createTx({
      id: 1,
      teamId: 7,
      createdAt: new Date(2026, 11, 10, 12, 0),
      template: {
        name: "Workstation",
        version: 5,
        needsSignature: false,
        TemplateField: [
          templateField(10, { label: "Serial (new label)" }),
          templateField(12, {
            fieldType: "SELECT",
            options: ["Desktop", "Laptop"],
            defaultValue: "Laptop",
          }),
        ],
        TemplateTask: [
          templateTask(20, { assigneeId: 5 }),
          templateTask(22, {
            conditionFieldId: 12,
            conditionValues: ["Laptop"],
            assigneeId: 5,
            dueAfterDays: 2,
          }),
        ],
      },
      // field 11 and step 21 were removed from the template; a null id
      // means the template field was deleted
      InstanceField: [
        { id: 100, fieldId: 10, label: "Serial", value: "5CG" },
        { id: 101, fieldId: 11, label: "Room", value: "2.14" },
        { id: 102, fieldId: null, label: "Old", value: "" },
      ],
      InstanceTask: [
        { id: 200, taskId: 20 },
        { id: 201, taskId: 21 },
      ],
      Signature: { id: 7 },
    });

    await expect(updateProcessToTemplate(client, 1, 3)).resolves.toEqual({
      templateName: "Workstation",
      added: 2,
      removed: 3,
      addedStepIds: [900],
    });

    expect(tx.instanceField.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: [101, 102] } },
    });
    // the kept field gets the new label, but keeps its value
    expect(tx.instanceField.update).toHaveBeenCalledWith({
      where: { id: 100 },
      data: expect.not.objectContaining({
        value: expect.anything() as unknown,
      }) as unknown,
    });
    expect(tx.instanceField.update).toHaveBeenCalledWith({
      where: { id: 100 },
      data: expect.objectContaining({ label: "Serial (new label)" }) as unknown,
    });
    expect(tx.instanceField.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        instanceId: 1,
        fieldId: 12,
        value: "Laptop",
        options: ["Desktop", "Laptop"],
      }) as unknown,
      select: { id: true },
    });
    // the history keeps the value that is lost, but no empty one
    expect(
      tx.processEvent.create.mock.calls.map(([args]) => args.data),
    ).toEqual([
      expect.objectContaining({ type: "TEMPLATE_UPDATED", userId: 3 }),
      expect.objectContaining({
        type: "FIELD_REMOVED",
        targetId: 101,
        targetName: "Room",
        oldValue: "2.14",
      }),
    ]);

    expect(tx.instanceTask.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: [201] } },
    });
    // a kept step keeps the assignee and the due date it has in the process
    expect(tx.instanceTask.update).toHaveBeenCalledWith({
      where: { id: 200 },
      data: {
        title: "Step 20",
        description: "",
        order: 20,
        conditionFieldId: null,
        conditionValues: Prisma.DbNull,
      },
    });
    // the new step's condition points to the process' copy of field 12
    expect(tx.instanceTask.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          instanceId: 1,
          taskId: 22,
          conditionFieldId: 500,
          conditionValues: ["Laptop"],
          assigneeId: 5,
          // counted from the day the process was started
          dueDate: day("2026-12-12"),
        }),
      ],
    });

    expect(tx.signature.delete).toHaveBeenCalledWith({ where: { id: 7 } });
    expect(tx.instanceTemplate.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { templateVersion: 5 },
    });
  });

  it("adds a signature the template now needs", async () => {
    const { tx, client } = createTx({
      id: 1,
      template: {
        name: "Handover",
        version: 2,
        needsSignature: true,
        TemplateField: [],
        TemplateTask: [],
      },
      InstanceField: [],
      InstanceTask: [],
      Signature: null,
    });

    await updateProcessToTemplate(client, 1, 3);

    expect(tx.signature.create).toHaveBeenCalledWith({
      data: { instanceId: 1 },
    });
    expect(tx.instanceField.deleteMany).not.toHaveBeenCalled();
    expect(tx.instanceTask.createMany).not.toHaveBeenCalled();
  });
});

describe("createProcessFromTemplate", () => {
  type StartTx = Parameters<typeof createProcessFromTemplate>[0];

  function start(
    template: object,
    {
      fixed = [],
      members = [],
    }: {
      fixed?: { fieldId: number; value: string }[];
      members?: number[];
    } = {},
  ) {
    const tx = {
      template: {
        findUnique: vi.fn(async () => ({
          id: 3,
          teamId: 7,
          name: "Server maintenance",
          version: 1,
          active: true,
          needsSignature: false,
          TemplateField: [],
          TemplateTask: [],
          ...template,
        })),
      },
      instanceTemplate: {
        create: vi.fn(async () => ({ id: 99, teamId: 7 })),
      },
      instanceField: {
        create: vi.fn(
          async (_: { data: { fieldId: number; value: string } }) => ({
            id: 500,
          }),
        ),
      },
      instanceTask: {
        createMany: vi.fn(async (_: { data: object[] }) => ({ count: 0 })),
      },
      processScheduleValue: { findMany: vi.fn(async () => fixed) },
      teamMember: {
        findMany: vi.fn(async () => members.map((userId) => ({ userId }))),
      },
      processEvent: { create: vi.fn(async (_: { data: object }) => ({})) },
    };
    return {
      tx,
      client: tx as unknown as StartTx,
      /** Start values by template field. */
      values: () =>
        Object.fromEntries(
          tx.instanceField.create.mock.calls.map(([{ data }]) => [
            data.fieldId,
            data.value,
          ]),
        ),
    };
  }

  const fields = [
    templateField(10, { defaultValue: "srv-01" }),
    templateField(11, {
      fieldType: "SELECT",
      options: ["Berlin", "Hamburg"],
      // no choice any more
      defaultValue: "Munich",
    }),
    templateField(12),
  ];

  it("starts the fields with the template's default values", async () => {
    const { tx, client, values } = start({ TemplateField: fields });

    await createProcessFromTemplate(client, {
      templateId: 3,
      teamId: 7,
      createdById: 1,
    });

    expect(values()).toEqual({ 10: "srv-01", 11: "", 12: "" });
    expect(tx.processScheduleValue.findMany).not.toHaveBeenCalled();
    expect(tx.processEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        instanceId: 99,
        type: "STARTED",
        userId: 1,
      }) as unknown,
    });
  });

  it("prefers given values to those of the schedule and the defaults", async () => {
    const { tx, client, values } = start(
      { TemplateField: fields },
      {
        fixed: [
          { fieldId: 10, value: "srv-02" },
          { fieldId: 11, value: "Berlin" },
          { fieldId: 12, value: "Rack 4" },
        ],
      },
    );

    await createProcessFromTemplate(client, {
      templateId: 3,
      teamId: 7,
      createdById: 1,
      scheduleId: 15,
      values: [{ fieldId: 12, value: "Rack 9" }],
    });

    expect(tx.processScheduleValue.findMany).toHaveBeenCalledWith({
      where: { scheduleId: 15 },
    });
    expect(values()).toEqual({ 10: "srv-02", 11: "Berlin", 12: "Rack 9" });
    // nobody started it; the schedule did
    expect(tx.processEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        type: "SCHEDULED",
        userId: null,
      }) as unknown,
    });
  });

  it("falls back to the default when the schedule's value fits no more", async () => {
    const { client, values } = start(
      {
        TemplateField: [
          templateField(11, {
            fieldType: "SELECT",
            options: ["Berlin", "Hamburg"],
            defaultValue: "Hamburg",
          }),
        ],
      },
      { fixed: [{ fieldId: 11, value: "Munich" }] },
    );

    await createProcessFromTemplate(client, {
      templateId: 3,
      teamId: 7,
      createdById: null,
      scheduleId: 15,
    });

    expect(values()).toEqual({ 11: "Hamburg" });
  });

  it("assigns the steps and dates them from the day of the start", async () => {
    const { tx, client } = start(
      {
        TemplateTask: [
          templateTask(20, { assigneeId: 5, dueAfterDays: 0 }),
          // has left the team since
          templateTask(21, { assigneeId: 6, dueAfterDays: 3 }),
          templateTask(22),
        ],
      },
      { members: [5] },
    );

    await createProcessFromTemplate(
      client,
      { templateId: 3, teamId: 7, createdById: 1 },
      new Date(2026, 11, 30, 23, 30),
    );

    expect(tx.instanceTask.createMany.mock.calls[0]?.[0].data).toEqual([
      expect.objectContaining({
        taskId: 20,
        assigneeId: 5,
        dueDate: day("2026-12-30"),
      }),
      expect.objectContaining({
        taskId: 21,
        assigneeId: null,
        dueDate: day("2027-01-02"),
      }),
      expect.objectContaining({ taskId: 22, assigneeId: null, dueDate: null }),
    ]);
  });

  it("starts nothing from a deactivated template", async () => {
    const tx = {
      template: {
        findUnique: vi.fn(async () => ({
          id: 3,
          teamId: 7,
          active: false,
          TemplateField: [],
          TemplateTask: [],
        })),
      },
      instanceTemplate: { create: vi.fn() },
    };

    await expect(
      createProcessFromTemplate(
        tx as unknown as Parameters<typeof createProcessFromTemplate>[0],
        { templateId: 3, teamId: 7, createdById: 1 },
      ),
    ).resolves.toBeNull();
    expect(tx.instanceTemplate.create).not.toHaveBeenCalled();
  });
});

describe("assertTemplateFieldValues", () => {
  const db = {
    templateField: {
      findMany: vi.fn(async () => [
        { id: 10, label: "Server", fieldType: "TEXT", options: null },
        { id: 11, label: "Date", fieldType: "DATE", options: null },
      ]),
    },
  } as unknown as Parameters<typeof assertTemplateFieldValues>[0];

  it("accepts values that suit their fields", async () => {
    await expect(
      assertTemplateFieldValues(db, 3, [
        { fieldId: 10, value: "srv-01" },
        { fieldId: 11, value: "2027-01-31" },
      ]),
    ).resolves.toBeUndefined();
  });

  it("names the field in its message", async () => {
    await expect(
      assertTemplateFieldValues(db, 3, [{ fieldId: 11, value: "soon" }]),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Date: Expected a date (YYYY-MM-DD).",
    });
    await expect(
      assertTemplateFieldValues(db, 3, [{ fieldId: 99, value: "x" }]),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
