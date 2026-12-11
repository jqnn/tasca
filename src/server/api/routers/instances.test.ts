import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import { createMockDb, createTestCaller } from "~/test/router-helpers";

vi.mock("~/server/auth", () => ({ auth: vi.fn() }));
vi.mock("~/server/db", () => ({ db: {} }));

const models = {
  template: ["findUnique"],
  instanceTemplate: ["findUnique", "create", "update"],
  instanceField: ["findUnique", "update", "createMany", "create"],
  instanceTask: ["findUnique", "update", "createMany", "create"],
  signature: ["findUnique", "update", "create"],
  project: ["findUnique", "update"],
};

let mock: ReturnType<typeof createMockDb>;

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  mock = createMockDb(models);
});

describe("instance.create", () => {
  it("creates the process and its children inside one transaction", async () => {
    mock.tx.template!.findUnique!.mockResolvedValue({
      id: 3,
      teamId: 7,
      needsSignature: true,
      TemplateField: [{ id: 10 }, { id: 11 }],
      TemplateTask: [{ id: 20 }],
    });
    mock.tx.instanceTemplate!.create!.mockResolvedValue({ id: 99 });

    const result = await createTestCaller(mock).instance.create({
      teamId: 7,
      templateId: 3,
      userId: "1",
    });

    expect(result).toEqual({ id: 99 });
    expect(mock.$transaction).toHaveBeenCalledTimes(1);
    expect(mock.tx.instanceField!.createMany).toHaveBeenCalledWith({
      data: [
        { fieldId: 10, instanceId: 99 },
        { fieldId: 11, instanceId: 99 },
      ],
    });
    expect(mock.tx.instanceTask!.createMany).toHaveBeenCalledWith({
      data: [{ taskId: 20, instanceId: 99 }],
    });
    expect(mock.tx.signature!.create).toHaveBeenCalledWith({
      data: { instanceId: 99 },
    });
    // Nothing is written outside of the transaction.
    expect(mock.db.instanceTemplate!.create).not.toHaveBeenCalled();
    expect(mock.db.instanceField!.create).not.toHaveBeenCalled();
    expect(mock.tx.instanceField!.create).not.toHaveBeenCalled();
  });

  it("does not create a process from another team's template", async () => {
    mock.tx.template!.findUnique!.mockResolvedValue({
      id: 3,
      teamId: 8,
      needsSignature: false,
      TemplateField: [],
      TemplateTask: [],
    });

    const result = await createTestCaller(mock).instance.create({
      teamId: 7,
      templateId: 3,
      userId: "1",
    });

    expect(result).toBeNull();
    expect(mock.tx.instanceTemplate!.create).not.toHaveBeenCalled();
  });

  it("rejects invalid ids", async () => {
    await expect(
      createTestCaller(mock).instance.create({
        teamId: 1.5,
        templateId: -1,
        userId: "1",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mock.$transaction).not.toHaveBeenCalled();
  });
});

describe("instance.updateInstanceState", () => {
  it("rejects completing a process with open tasks", async () => {
    mock.tx.instanceTemplate!.findUnique!.mockResolvedValue({
      status: "OPEN",
      InstanceTask: [{ status: "COMPLETED" }, { status: "OPEN" }],
      InstanceField: [{ value: "x" }],
    });

    await expect(
      createTestCaller(mock).instance.updateInstanceState({
        id: 1,
        value: "COMPLETED",
      }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(mock.tx.instanceTemplate!.update).not.toHaveBeenCalled();
  });

  it("rejects completing a process with empty fields", async () => {
    mock.tx.instanceTemplate!.findUnique!.mockResolvedValue({
      status: "OPEN",
      InstanceTask: [{ status: "COMPLETED" }],
      InstanceField: [{ value: "x" }, { value: "" }],
    });

    await expect(
      createTestCaller(mock).instance.updateInstanceState({
        id: 1,
        value: "COMPLETED",
      }),
    ).rejects.toBeInstanceOf(TRPCError);
    expect(mock.tx.instanceTemplate!.update).not.toHaveBeenCalled();
  });

  it("completes a finished process and sets closedAt", async () => {
    mock.tx.instanceTemplate!.findUnique!.mockResolvedValue({
      status: "OPEN",
      InstanceTask: [{ status: "COMPLETED" }],
      InstanceField: [{ value: "x" }],
    });
    mock.tx.instanceTemplate!.update!.mockResolvedValue({ id: 1 });

    await createTestCaller(mock).instance.updateInstanceState({
      id: 1,
      value: "COMPLETED",
    });

    expect(mock.tx.instanceTemplate!.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { status: "COMPLETED", closedAt: expect.any(Date) as Date },
    });
  });

  it("clears closedAt when reopening", async () => {
    mock.tx.instanceTemplate!.findUnique!.mockResolvedValue({
      status: "COMPLETED",
      InstanceTask: [],
      InstanceField: [],
    });
    mock.tx.instanceTemplate!.update!.mockResolvedValue({ id: 1 });

    await createTestCaller(mock).instance.updateInstanceState({
      id: 1,
      value: "OPEN",
    });

    expect(mock.tx.instanceTemplate!.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { status: "OPEN", closedAt: null },
    });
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

describe("instance updates on completed processes", () => {
  it("rejects field edits", async () => {
    mock.tx.instanceField!.findUnique!.mockResolvedValue({
      instance: { status: "COMPLETED" },
    });

    await expect(
      createTestCaller(mock).instance.updateValue({ id: 1, value: "x" }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(mock.tx.instanceField!.update).not.toHaveBeenCalled();
  });

  it("rejects non-PNG signatures before touching the database", async () => {
    await expect(
      createTestCaller(mock).instance.updateSignature({
        id: 1,
        value: "<svg/>",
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
