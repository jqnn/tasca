import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import { createMockDb, createTestCaller } from "~/test/router-helpers";
import { PROCESS_EXPORT_MAX } from "~/lib/validators";

vi.mock("~/server/auth", () => ({ auth: vi.fn() }));
vi.mock("~/server/db", () => ({ db: {} }));

const notify = vi.hoisted(() => ({
  notifyProcessAssigned: vi.fn(),
  notifyStepsAssigned: vi.fn(),
}));
vi.mock("~/server/notifications", () => notify);

const models = {
  template: ["findUnique", "findMany"],
  templateField: ["findMany"],
  instanceTemplate: [
    "findUnique",
    "findUniqueOrThrow",
    "findMany",
    "groupBy",
    "create",
    "update",
  ],
  instanceField: ["findUnique", "update", "createMany", "create"],
  instanceTask: [
    "findUnique",
    "findUniqueOrThrow",
    "findMany",
    "update",
    "createMany",
    "create",
  ],
  signature: ["findUnique", "count", "update", "create"],
  processEvent: ["findFirst", "findMany", "create", "update", "delete"],
  teamMember: ["findMany"],
  user: ["findMany"],
  project: ["findUnique", "update"],
};

let mock: ReturnType<typeof createMockDb>;

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  notify.notifyProcessAssigned.mockClear();
  notify.notifyStepsAssigned.mockClear();
  mock = createMockDb(models);
  // what the transaction reports back; single tests say more about it
  mock.tx.instanceTemplate!.update!.mockResolvedValue({
    id: 1,
    teamId: 7,
    template: { name: "Workstation" },
  });
  mock.tx.instanceField!.update!.mockResolvedValue({ id: 1, instanceId: 5 });
  mock.tx.signature!.count!.mockResolvedValue(0);
});

/** The entries written to the history of a process, in order. */
function recorded() {
  return mock.tx.processEvent!.create!.mock.calls.map(
    ([args]) => (args as { data: Record<string, unknown> }).data,
  );
}

describe("instance.findAll", () => {
  it("pages through all processes without skipping one", async () => {
    const rows = [1, 2, 3, 4, 5].map((id) => ({ id }));
    // what Prisma returns for `cursor`/`skip`/`take` ordered by id
    mock.db.instanceTemplate!.findMany!.mockImplementation(
      (args: { take: number; skip?: number; cursor?: { id: number } }) => {
        const start = args.cursor
          ? rows.findIndex((row) => row.id === args.cursor!.id)
          : 0;
        // returned synchronously; the router awaits it either way
        return rows.slice(
          start + (args.skip ?? 0),
          start + (args.skip ?? 0) + args.take,
        );
      },
    );

    const caller = createTestCaller(mock);
    const seen: number[] = [];
    let cursor: number | null = null;
    do {
      const page: Awaited<ReturnType<typeof caller.instance.findAll>> =
        await caller.instance.findAll({
          teamId: 7,
          limit: 2,
          cursor,
        });
      seen.push(...page.instances.map((instance) => instance.id));
      cursor = page.nextCursor;
    } while (cursor !== null);

    expect(seen).toEqual([1, 2, 3, 4, 5]);
  });

  it("lists the newest first when asked to", async () => {
    mock.db.instanceTemplate!.findMany!.mockResolvedValue([]);
    await createTestCaller(mock).instance.findAll({
      teamId: 7,
      status: "CANCELLED",
      order: "desc",
    });
    expect(mock.db.instanceTemplate!.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { teamId: 7, status: "CANCELLED" },
        orderBy: { id: "desc" },
      }),
    );
  });
});

describe("instance.filters", () => {
  it("offers people who have left the team but still have processes", async () => {
    mock.db.template!.findMany!.mockResolvedValue([]);
    mock.db.instanceTemplate!.groupBy!.mockResolvedValue([
      { assigneeId: 4 },
      { assigneeId: 9 },
    ]);
    mock.db.user!.findMany!.mockResolvedValue([]);

    await createTestCaller(mock).instance.filters({ teamId: 7 });

    expect(mock.db.user!.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [{ TeamMember: { some: { teamId: 7 } } }, { id: { in: [4, 9] } }],
        },
      }),
    );
  });
});

describe("instance.export", () => {
  const process = (id: number) => ({
    id,
    InstanceField: [{ id: 1, label: "Server", value: "srv-01" }],
    InstanceTask: [
      { status: "COMPLETED", conditionFieldId: null, conditionValues: null },
      { status: "OPEN", conditionFieldId: null, conditionValues: null },
    ],
  });

  it("returns matching processes with their progress", async () => {
    mock.db.instanceTemplate!.findMany!.mockResolvedValue([process(1)]);

    const result = await createTestCaller(mock).instance.export({
      teamId: 7,
      templateId: 3,
    });

    expect(mock.db.instanceTemplate!.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { teamId: 7, templateId: 3 },
        orderBy: { id: "asc" },
      }),
    );
    expect(result).toEqual({
      processes: [
        {
          id: 1,
          InstanceField: [{ id: 1, label: "Server", value: "srv-01" }],
          progress: { done: 1, total: 2 },
        },
      ],
      truncated: false,
    });
  });

  it("tells when there are more than fit", async () => {
    mock.db.instanceTemplate!.findMany!.mockResolvedValue(
      Array.from({ length: PROCESS_EXPORT_MAX + 1 }, (_, i) => process(i + 1)),
    );

    const result = await createTestCaller(mock).instance.export({ teamId: 7 });

    expect(result.processes).toHaveLength(PROCESS_EXPORT_MAX);
    expect(result.truncated).toBe(true);
  });
});

describe("instance.find", () => {
  it("tells whether a value changed after the process was signed", async () => {
    const signedAt = new Date("2026-12-12T09:00:00Z");
    const changedAt = new Date("2026-12-12T10:00:00Z");
    mock.db.instanceTemplate!.findUnique!.mockResolvedValue({
      id: 1,
      teamId: 7,
      Signature: { signedAt },
    });
    mock.db.processEvent!.findFirst!.mockResolvedValue({
      createdAt: changedAt,
    });

    await expect(
      createTestCaller(mock).instance.find({ id: 1 }),
    ).resolves.toMatchObject({ changedAfterSigning: changedAt });
    expect(mock.db.processEvent!.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          instanceId: 1,
          type: { in: ["FIELD_CHANGED", "FIELD_REMOVED"] },
          createdAt: { gt: signedAt },
        },
      }),
    );
  });

  it("does not look for changes of an unsigned process", async () => {
    mock.db.instanceTemplate!.findUnique!.mockResolvedValue({
      id: 1,
      teamId: 7,
      Signature: { signedAt: null },
    });

    await expect(
      createTestCaller(mock).instance.find({ id: 1 }),
    ).resolves.toMatchObject({ changedAfterSigning: null });
    expect(mock.db.processEvent!.findFirst).not.toHaveBeenCalled();
  });
});

describe("instance.history", () => {
  it("returns pages, newest first", async () => {
    mock.db.processEvent!.findMany!.mockResolvedValue([
      { id: 9 },
      { id: 8 },
      { id: 5 },
    ]);

    await expect(
      createTestCaller(mock).instance.history({ id: 1, limit: 2, cursor: 10 }),
    ).resolves.toEqual({ events: [{ id: 9 }, { id: 8 }], nextCursor: 8 });
    expect(mock.db.processEvent!.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { instanceId: 1, id: { lt: 10 } },
        orderBy: { id: "desc" },
        take: 3,
      }),
    );
  });

  it("ends without a cursor", async () => {
    mock.db.processEvent!.findMany!.mockResolvedValue([{ id: 9 }]);
    await expect(
      createTestCaller(mock).instance.history({ id: 1 }),
    ).resolves.toEqual({ events: [{ id: 9 }], nextCursor: null });
  });
});

describe("instance.create", () => {
  it("creates the process and its children inside one transaction", async () => {
    mock.tx.template!.findUnique!.mockResolvedValue({
      id: 3,
      teamId: 7,
      needsSignature: true,
      version: 2,
      active: true,
      TemplateField: [
        {
          id: 10,
          label: "Serial",
          placeHolder: "",
          fieldType: "TEXT",
          options: null,
          required: true,
          defaultValue: null,
          order: 0,
        },
        {
          id: 11,
          label: "Type",
          placeHolder: "",
          fieldType: "SELECT",
          options: ["Desktop", "Laptop"],
          required: false,
          defaultValue: null,
          order: 1,
        },
      ],
      TemplateTask: [
        {
          id: 20,
          task: "Encrypt",
          description: "",
          order: 0,
          conditionFieldId: 11,
          conditionValues: ["Laptop"],
          assigneeId: null,
          dueAfterDays: null,
        },
      ],
    });
    const created = { id: 99, teamId: 7, assigneeId: 4 };
    mock.tx.instanceTemplate!.create!.mockResolvedValue(created);
    mock.tx
      .instanceField!.create!.mockResolvedValueOnce({ id: 50 })
      .mockResolvedValueOnce({ id: 51 });

    const result = await createTestCaller(mock).instance.create({
      teamId: 7,
      templateId: 3,
      assigneeId: 4,
    });

    expect(result).toEqual(created);
    expect(mock.$transaction).toHaveBeenCalledTimes(1);
    expect(mock.tx.instanceTemplate!.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ templateVersion: 2 }) as unknown,
    });
    expect(mock.tx.instanceField!.create).toHaveBeenCalledTimes(2);
    expect(mock.tx.instanceField!.create).toHaveBeenLastCalledWith({
      data: expect.objectContaining({
        fieldId: 11,
        instanceId: 99,
        value: "",
        label: "Type",
        fieldType: "SELECT",
        options: ["Desktop", "Laptop"],
        required: false,
      }) as unknown,
      select: { id: true },
    });
    // the step's condition points to the process' copy of the field
    expect(mock.tx.instanceTask!.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          taskId: 20,
          instanceId: 99,
          title: "Encrypt",
          conditionFieldId: 51,
          conditionValues: ["Laptop"],
        }),
      ],
    });
    expect(mock.tx.signature!.create).toHaveBeenCalledWith({
      data: { instanceId: 99 },
    });
    expect(recorded()).toEqual([
      expect.objectContaining({ instanceId: 99, type: "STARTED", userId: 1 }),
    ]);
    // Nothing is written outside of the transaction.
    expect(mock.db.instanceTemplate!.create).not.toHaveBeenCalled();
    expect(mock.db.instanceField!.create).not.toHaveBeenCalled();
    // the process' assignee and those of its steps
    const notice = { instanceId: 99, actorId: 1 };
    expect(notify.notifyProcessAssigned).toHaveBeenCalledWith(
      expect.anything(),
      notice,
    );
    expect(notify.notifyStepsAssigned).toHaveBeenCalledWith(
      expect.anything(),
      notice,
    );
  });

  it("checks start values against the template", async () => {
    mock.db.templateField!.findMany!.mockResolvedValue([
      { id: 10, label: "Size", fieldType: "NUMBER", options: null },
    ]);

    await expect(
      createTestCaller(mock).instance.create({
        teamId: 7,
        templateId: 3,
        values: [{ fieldId: 10, value: "many" }],
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Size: Expected a number.",
    });
    expect(mock.$transaction).not.toHaveBeenCalled();
  });

  it("does not create a process from another team's template", async () => {
    mock.db.template!.findUnique!.mockResolvedValue({ teamId: 8 });

    await expect(
      createTestCaller(mock).instance.create({
        teamId: 7,
        templateId: 3,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mock.$transaction).not.toHaveBeenCalled();
  });

  it("does not start a process from a deactivated template", async () => {
    mock.db.template!.findUnique!.mockResolvedValue({
      teamId: 7,
      active: false,
    });

    await expect(
      createTestCaller(mock).instance.create({ teamId: 7, templateId: 3 }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(mock.$transaction).not.toHaveBeenCalled();
  });

  it("rejects invalid ids", async () => {
    await expect(
      createTestCaller(mock).instance.create({
        teamId: 1.5,
        templateId: -1,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mock.$transaction).not.toHaveBeenCalled();
  });
});

describe("instance.updateInstanceState", () => {
  const step = (status: string) => ({
    status,
    conditionFieldId: null,
    conditionValues: null,
  });
  const field = (value: string, required = true) => ({
    id: 1,
    value,
    required,
  });
  const include = { template: { select: { name: true } } };

  it("rejects completing a process with open tasks", async () => {
    mock.tx.instanceTemplate!.findUnique!.mockResolvedValue({
      status: "OPEN",
      InstanceTask: [step("COMPLETED"), step("OPEN")],
      InstanceField: [field("x")],
    });

    await expect(
      createTestCaller(mock).instance.updateInstanceState({
        id: 1,
        value: "COMPLETED",
      }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(mock.tx.instanceTemplate!.update).not.toHaveBeenCalled();
  });

  it("rejects completing a process with empty required fields", async () => {
    mock.tx.instanceTemplate!.findUnique!.mockResolvedValue({
      status: "OPEN",
      InstanceTask: [step("COMPLETED")],
      InstanceField: [field("x"), field("")],
    });

    await expect(
      createTestCaller(mock).instance.updateInstanceState({
        id: 1,
        value: "COMPLETED",
      }),
    ).rejects.toBeInstanceOf(TRPCError);
    expect(mock.tx.instanceTemplate!.update).not.toHaveBeenCalled();
  });

  it("rejects completing a process without the signature it needs", async () => {
    mock.tx.instanceTemplate!.findUnique!.mockResolvedValue({
      status: "OPEN",
      InstanceTask: [step("COMPLETED")],
      InstanceField: [field("x")],
    });
    mock.tx.signature!.count!.mockResolvedValue(1);

    await expect(
      createTestCaller(mock).instance.updateInstanceState({
        id: 1,
        value: "COMPLETED",
      }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(mock.tx.signature!.count).toHaveBeenCalledWith({
      where: { instanceId: 1, signature: null },
    });
    expect(mock.tx.instanceTemplate!.update).not.toHaveBeenCalled();
  });

  it("completes a finished process and stores when and by whom", async () => {
    mock.tx.instanceTemplate!.findUnique!.mockResolvedValue({
      status: "OPEN",
      InstanceTask: [step("COMPLETED")],
      // an optional field may stay empty
      InstanceField: [field("x"), field("", false)],
    });

    await createTestCaller(mock).instance.updateInstanceState({
      id: 1,
      value: "COMPLETED",
    });

    expect(mock.tx.instanceTemplate!.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: {
        status: "COMPLETED",
        closedAt: expect.any(Date) as Date,
        closedById: 1,
        cancelReason: null,
      },
      include,
    });
    expect(recorded()).toEqual([
      expect.objectContaining({ type: "COMPLETED", userId: 1 }),
    ]);
  });

  it("cancels an unfinished process with a reason", async () => {
    mock.tx.instanceTemplate!.findUnique!.mockResolvedValue({
      status: "OPEN",
      InstanceTask: [step("OPEN")],
      InstanceField: [field("")],
    });
    mock.tx.instanceTemplate!.update!.mockResolvedValue({
      id: 1,
      teamId: 7,
      cancelReason: "Started twice",
      template: { name: "Workstation" },
    });

    await createTestCaller(mock).instance.updateInstanceState({
      id: 1,
      value: "CANCELLED",
      reason: " Started twice ",
    });

    expect(mock.tx.instanceTemplate!.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: {
        status: "CANCELLED",
        closedAt: expect.any(Date) as Date,
        closedById: 1,
        cancelReason: "Started twice",
      },
      include,
    });
    expect(recorded()).toEqual([
      expect.objectContaining({
        type: "CANCELLED",
        newValue: "Started twice",
      }),
    ]);
  });

  it("needs a reason to cancel", async () => {
    await expect(
      createTestCaller(mock).instance.updateInstanceState({
        id: 1,
        value: "CANCELLED",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mock.$transaction).not.toHaveBeenCalled();
  });

  it("only completes or cancels open processes", async () => {
    for (const [status, value] of [
      ["COMPLETED", "CANCELLED"],
      ["CANCELLED", "COMPLETED"],
      ["CANCELLED", "CANCELLED"],
    ] as const) {
      mock.tx.instanceTemplate!.findUnique!.mockResolvedValue({
        status,
        InstanceTask: [],
        InstanceField: [],
      });
      await expect(
        createTestCaller(mock).instance.updateInstanceState({
          id: 1,
          value,
          reason: "Late",
        }),
      ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    }
    expect(mock.tx.instanceTemplate!.update).not.toHaveBeenCalled();
  });

  it("keeps who completed a process when it is completed again", async () => {
    mock.tx.instanceTemplate!.findUnique!.mockResolvedValue({
      status: "COMPLETED",
      InstanceTask: [],
      InstanceField: [],
    });
    mock.tx.instanceTemplate!.findUniqueOrThrow!.mockResolvedValue({
      id: 1,
      closedById: 4,
    });

    await expect(
      createTestCaller(mock).instance.updateInstanceState({
        id: 1,
        value: "COMPLETED",
      }),
    ).resolves.toEqual({ id: 1, closedById: 4 });
    expect(mock.tx.instanceTemplate!.update).not.toHaveBeenCalled();
    expect(recorded()).toEqual([]);
  });

  it("forgets how a process ended when reopening it", async () => {
    mock.tx.instanceTemplate!.findUnique!.mockResolvedValue({
      status: "CANCELLED",
      InstanceTask: [],
      InstanceField: [],
    });

    await createTestCaller(mock).instance.updateInstanceState({
      id: 1,
      value: "OPEN",
    });

    expect(mock.tx.instanceTemplate!.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: {
        status: "OPEN",
        closedAt: null,
        closedById: null,
        cancelReason: null,
      },
      include,
    });
    expect(recorded()).toEqual([expect.objectContaining({ type: "REOPENED" })]);
  });

  it("returns NOT_FOUND for unknown processes", async () => {
    mock.tx.instanceTemplate!.findUnique!.mockResolvedValue(null);

    await expect(
      createTestCaller(mock).instance.updateInstanceState({
        id: 1,
        value: "COMPLETED",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("instance updates on closed processes", () => {
  it.each(["COMPLETED", "CANCELLED"])(
    "rejects edits of a process that is %s",
    async (status) => {
      const parent = { instanceId: 5, instance: { status } };
      mock.tx.instanceField!.findUnique!.mockResolvedValue(parent);
      mock.tx.instanceTask!.findUnique!.mockResolvedValue(parent);
      mock.tx.signature!.findUnique!.mockResolvedValue(parent);
      mock.tx.instanceTemplate!.findUnique!.mockResolvedValue({ status });
      const { instance } = createTestCaller(mock);

      for (const change of [
        instance.updateValue({ id: 1, value: "x" }),
        instance.updateState({ id: 1, value: true }),
        instance.updateStepNote({ id: 1, note: "x" }),
        instance.updateStepDetails({ id: 1, dueDate: "2027-01-15" }),
        instance.updateDetails({ id: 1, dueDate: "2027-01-15" }),
        instance.updateSignature({
          id: 1,
          value: "data:image/png;base64,iVBORw0KGgo=",
          signerName: "Erika Muster",
        }),
        instance.updateToTemplate({ id: 1 }),
      ]) {
        await expect(change).rejects.toMatchObject({
          code: "PRECONDITION_FAILED",
        });
      }
      expect(mock.tx.instanceField!.update).not.toHaveBeenCalled();
      expect(mock.tx.instanceTask!.update).not.toHaveBeenCalled();
      expect(mock.tx.signature!.update).not.toHaveBeenCalled();
      expect(mock.tx.instanceTemplate!.update).not.toHaveBeenCalled();
      expect(recorded()).toEqual([]);
    },
  );

  it("rejects non-PNG signatures before touching the database", async () => {
    await expect(
      createTestCaller(mock).instance.updateSignature({
        id: 1,
        value: "<svg/>",
        signerName: "Erika Muster",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mock.$transaction).not.toHaveBeenCalled();
  });
});

describe("instance.updateSignature", () => {
  const value = "data:image/png;base64,iVBORw0KGgo=";

  it("stores who signed, when, and with which account", async () => {
    mock.tx.signature!.findUnique!.mockResolvedValue({
      instanceId: 5,
      instance: { status: "OPEN" },
    });

    await createTestCaller(mock).instance.updateSignature({
      id: 2,
      value,
      signerName: " Erika Muster ",
    });

    const signedAt = expect.any(Date) as Date;
    expect(mock.tx.signature!.update).toHaveBeenCalledWith({
      where: { id: 2 },
      data: {
        signature: value,
        signerName: "Erika Muster",
        signedAt,
        signedById: 1,
      },
    });
    expect(recorded()).toEqual([
      expect.objectContaining({
        instanceId: 5,
        userId: 1,
        type: "SIGNED",
        newValue: "Erika Muster",
      }),
    ]);
  });

  it("needs a name", async () => {
    await expect(
      createTestCaller(mock).instance.updateSignature({
        id: 2,
        value,
        signerName: "  ",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mock.$transaction).not.toHaveBeenCalled();
  });
});

describe("instance steps and fields", () => {
  it("rejects a value that is not one of the field's choices", async () => {
    mock.tx.instanceField!.findUnique!.mockResolvedValue({
      instance: { status: "OPEN" },
      fieldType: "SELECT",
      options: ["Desktop", "Laptop"],
    });

    await expect(
      createTestCaller(mock).instance.updateValue({ id: 1, value: "Tablet" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mock.tx.instanceField!.update).not.toHaveBeenCalled();
  });

  it("stores a valid date and remembers what it was", async () => {
    mock.tx.instanceField!.findUnique!.mockResolvedValue({
      instanceId: 5,
      instance: { status: "OPEN" },
      label: "Handover",
      value: "2027-01-10",
      fieldType: "DATE",
      options: null,
    });

    await createTestCaller(mock).instance.updateValue({
      id: 1,
      value: "2027-01-15",
    });

    expect(mock.tx.instanceField!.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { value: "2027-01-15" },
    });
    expect(recorded()).toEqual([
      expect.objectContaining({
        instanceId: 5,
        userId: 1,
        type: "FIELD_CHANGED",
        targetId: 1,
        targetName: "Handover",
        oldValue: "2027-01-10",
        newValue: "2027-01-15",
      }),
    ]);
  });

  it("tells the assignees of steps that apply since the change", async () => {
    mock.tx.instanceField!.findUnique!.mockResolvedValue({
      instanceId: 5,
      instance: { status: "OPEN" },
      label: "Type",
      value: "Desktop",
      fieldType: "SELECT",
      options: ["Desktop", "Laptop"],
    });
    const step = (id: number, conditionValues: string[]) => ({
      id,
      conditionFieldId: 1,
      conditionValues,
    });
    mock.tx.instanceTask!.findMany!.mockResolvedValue([
      step(30, ["Laptop"]),
      step(31, ["Desktop"]),
      step(32, ["Desktop", "Laptop"]),
    ]);

    await createTestCaller(mock).instance.updateValue({
      id: 1,
      value: "Laptop",
    });

    expect(notify.notifyStepsAssigned).toHaveBeenCalledTimes(1);
    expect(notify.notifyStepsAssigned).toHaveBeenCalledWith(expect.anything(), {
      instanceId: 5,
      actorId: 1,
      stepIds: [30],
    });
  });

  it("records who marked a step as not applicable, and when", async () => {
    mock.tx.instanceTask!.findUnique!.mockResolvedValue({
      instanceId: 5,
      instance: { status: "OPEN" },
      title: "Encrypt",
      status: "OPEN",
    });

    await createTestCaller(mock).instance.updateStepStatus({
      id: 3,
      status: "SKIPPED",
    });

    expect(mock.tx.instanceTask!.update).toHaveBeenCalledWith({
      where: { id: 3 },
      data: {
        status: "SKIPPED",
        completedAt: expect.any(Date) as Date,
        completedById: 1,
      },
    });
    expect(recorded()).toEqual([
      expect.objectContaining({
        instanceId: 5,
        type: "STEP_SKIPPED",
        targetId: 3,
        targetName: "Encrypt",
      }),
    ]);
  });

  it("forgets who settled a step when it is reopened", async () => {
    mock.tx.instanceTask!.findUnique!.mockResolvedValue({
      instance: { status: "OPEN" },
      status: "COMPLETED",
    });

    await createTestCaller(mock).instance.updateStepStatus({
      id: 3,
      status: "OPEN",
    });

    expect(mock.tx.instanceTask!.update).toHaveBeenCalledWith({
      where: { id: 3 },
      data: { status: "OPEN", completedAt: null, completedById: null },
    });
    expect(recorded()).toEqual([
      expect.objectContaining({ type: "STEP_REOPENED" }),
    ]);
  });

  it("keeps who settled a step when its status does not change", async () => {
    mock.tx.instanceTask!.findUnique!.mockResolvedValue({
      instance: { status: "OPEN" },
      status: "COMPLETED",
    });

    await createTestCaller(mock).instance.updateStepStatus({
      id: 3,
      status: "COMPLETED",
    });

    expect(mock.tx.instanceTask!.update).not.toHaveBeenCalled();
    expect(recorded()).toEqual([]);
  });

  it("assigns a step, dates it and tells its assignee", async () => {
    const erika = { id: 4, userName: "erika", displayName: "Erika Muster" };
    mock.tx.instanceTask!.findUnique!.mockResolvedValue({
      instanceId: 5,
      instance: { status: "OPEN" },
      title: "Encrypt",
      assigneeId: null,
      assignee: null,
      dueDate: null,
    });
    mock.tx.instanceTask!.update!.mockResolvedValue({
      id: 3,
      instanceId: 5,
      assigneeId: 4,
      assignee: erika,
      dueDate: new Date("2027-01-15T00:00:00Z"),
    });

    await createTestCaller(mock).instance.updateStepDetails({
      id: 3,
      assigneeId: 4,
      dueDate: "2027-01-15",
    });

    expect(mock.tx.instanceTask!.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 3 },
        data: { assigneeId: 4, dueDate: new Date("2027-01-15T00:00:00Z") },
      }),
    );
    // names and days instead of ids: the entry stays readable
    const target = { targetId: 3, targetName: "Encrypt", oldValue: null };
    expect(recorded()).toEqual([
      expect.objectContaining({
        ...target,
        type: "STEP_ASSIGNEE_CHANGED",
        newValue: "Erika Muster",
      }),
      expect.objectContaining({
        ...target,
        type: "STEP_DUE_DATE_CHANGED",
        newValue: "2027-01-15",
      }),
    ]);
    expect(notify.notifyStepsAssigned).toHaveBeenCalledWith(expect.anything(), {
      instanceId: 5,
      actorId: 1,
      stepIds: [3],
      assignedByActor: true,
    });
  });

  it("does not repeat the e-mail when only the due date changes", async () => {
    const step = { id: 3, instanceId: 5, assigneeId: 4, assignee: null };
    mock.tx.instanceTask!.findUnique!.mockResolvedValue({
      ...step,
      instance: { status: "OPEN" },
      title: "Encrypt",
      dueDate: null,
    });
    mock.tx.instanceTask!.update!.mockResolvedValue({ ...step, dueDate: null });

    await createTestCaller(mock).instance.updateStepDetails({
      id: 3,
      dueDate: null,
    });

    expect(notify.notifyStepsAssigned).not.toHaveBeenCalled();
    expect(recorded()).toEqual([]);
  });

  it("removes a blank note", async () => {
    mock.tx.instanceTask!.findUnique!.mockResolvedValue({
      instance: { status: "OPEN" },
    });

    await createTestCaller(mock).instance.updateStepNote({ id: 3, note: "  " });

    expect(mock.tx.instanceTask!.update).toHaveBeenCalledWith({
      where: { id: 3 },
      data: { note: null },
    });
  });

  it("rejects an assignee outside the team", async () => {
    mock.db
      .teamMember!.findUnique!.mockResolvedValueOnce({ role: "OWNER" })
      .mockResolvedValueOnce(null);

    await expect(
      createTestCaller(mock).instance.updateDetails({ id: 1, assigneeId: 9 }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    mock.db
      .teamMember!.findUnique!.mockResolvedValueOnce({ role: "OWNER" })
      .mockResolvedValueOnce(null);
    await expect(
      createTestCaller(mock).instance.updateStepDetails({
        id: 1,
        assigneeId: 9,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mock.$transaction).not.toHaveBeenCalled();
  });
});

describe("teamProjects.updateProjectState", () => {
  it("rejects completing a project with open tasks", async () => {
    mock.tx.project!.findUnique!.mockResolvedValue({
      ProjectTask: [{ status: "OPEN" }],
    });

    await expect(
      createTestCaller(mock).teamProjects.updateProjectState({
        id: 1,
        value: "COMPLETED",
      }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(mock.tx.project!.update).not.toHaveBeenCalled();
  });
});
