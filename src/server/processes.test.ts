import { Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import {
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
  ...overrides,
});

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
    },
    signature: {
      create: vi.fn(async () => ({})),
      delete: vi.fn(async () => ({})),
    },
  };
  return { tx, client: tx as unknown as Tx };
}

describe("updateProcessToTemplate", () => {
  it("returns null for an unknown process", async () => {
    const { client } = createTx(null);
    await expect(updateProcessToTemplate(client, 1)).resolves.toBeNull();
  });

  it("keeps, adds and removes fields and steps like the template", async () => {
    const { tx, client } = createTx({
      id: 1,
      template: {
        name: "Workstation",
        version: 5,
        needsSignature: false,
        TemplateField: [
          templateField(10, { label: "Serial (new label)" }),
          templateField(12, {
            fieldType: "SELECT",
            options: ["Desktop", "Laptop"],
          }),
        ],
        TemplateTask: [
          templateTask(20),
          templateTask(22, {
            conditionFieldId: 12,
            conditionValues: ["Laptop"],
          }),
        ],
      },
      // field 11 and step 21 were removed from the template; a null id
      // means the template field was deleted
      InstanceField: [
        { id: 100, fieldId: 10 },
        { id: 101, fieldId: 11 },
        { id: 102, fieldId: null },
      ],
      InstanceTask: [
        { id: 200, taskId: 20 },
        { id: 201, taskId: 21 },
      ],
      Signature: { id: 7 },
    });

    await expect(updateProcessToTemplate(client, 1)).resolves.toEqual({
      templateName: "Workstation",
      added: 2,
      removed: 3,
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
        value: "",
        options: ["Desktop", "Laptop"],
      }) as unknown,
      select: { id: true },
    });

    expect(tx.instanceTask.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: [201] } },
    });
    expect(tx.instanceTask.update).toHaveBeenCalledWith({
      where: { id: 200 },
      data: expect.objectContaining({
        title: "Step 20",
        conditionFieldId: null,
        conditionValues: Prisma.DbNull,
      }) as unknown,
    });
    // the new step's condition points to the process' copy of field 12
    expect(tx.instanceTask.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          instanceId: 1,
          taskId: 22,
          conditionFieldId: 500,
          conditionValues: ["Laptop"],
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

    await updateProcessToTemplate(client, 1);

    expect(tx.signature.create).toHaveBeenCalledWith({
      data: { instanceId: 1 },
    });
    expect(tx.instanceField.deleteMany).not.toHaveBeenCalled();
    expect(tx.instanceTask.createMany).not.toHaveBeenCalled();
  });
});

describe("createProcessFromTemplate", () => {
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
