import { Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { templateDefinition, templateExport } from "~/lib/validators";
import {
  createTemplateFromDefinition,
  templateExportOf,
} from "~/server/template-transfer";

type Tx = Parameters<typeof createTemplateFromDefinition>[0];
type Template = Parameters<typeof templateExportOf>[0];

const now = new Date("2026-12-15T10:00:00Z");

function template(overrides: Partial<Template> = {}): Template {
  return {
    id: 11,
    teamId: 7,
    name: "Workstation",
    description: "New PC",
    needsSignature: true,
    version: 3,
    active: true,
    createdById: 1,
    createdAt: now,
    TemplateField: [
      {
        id: 1,
        templateId: 11,
        label: "Serial",
        placeHolder: "e.g. 5CG",
        fieldType: "TEXT",
        options: null,
        required: false,
        defaultValue: null,
        order: 1,
      },
      {
        id: 2,
        templateId: 11,
        label: "Type",
        placeHolder: null,
        fieldType: "SELECT",
        options: ["Desktop", "Laptop"],
        required: true,
        defaultValue: "Laptop",
        order: 2,
      },
    ],
    TemplateTask: [
      {
        id: 5,
        templateId: 11,
        task: "Install",
        description: "",
        order: 1,
        conditionFieldId: null,
        conditionValues: null,
        // belongs to the template's team, so it is not exported
        assigneeId: 5,
        dueAfterDays: 3,
      },
      {
        id: 6,
        templateId: 11,
        task: "Encrypt",
        description: "BitLocker",
        order: 2,
        conditionFieldId: 2,
        // "Tablet" is no choice any more
        conditionValues: ["Laptop", "Tablet"],
        assigneeId: null,
        dueAfterDays: null,
      },
    ],
    ...overrides,
  };
}

describe("templateExportOf", () => {
  it("refers to condition fields by position, without ids", () => {
    const data = templateExportOf(template());

    expect(data).toEqual({
      format: "tasca.template",
      version: 1,
      template: {
        name: "Workstation",
        description: "New PC",
        needsSignature: true,
        fields: [
          {
            label: "Serial",
            placeHolder: "e.g. 5CG",
            type: "TEXT",
            options: null,
            required: false,
            defaultValue: null,
          },
          {
            label: "Type",
            placeHolder: null,
            type: "SELECT",
            options: ["Desktop", "Laptop"],
            required: true,
            defaultValue: "Laptop",
          },
        ],
        steps: [
          {
            title: "Install",
            description: "",
            condition: null,
            dueAfterDays: 3,
          },
          {
            title: "Encrypt",
            description: "BitLocker",
            condition: { field: 1, values: ["Laptop"] },
            dueAfterDays: null,
          },
        ],
      },
    });
    // what is exported can be imported again
    expect(templateExport.safeParse(data).success).toBe(true);
  });

  it("drops conditions whose values are all gone", () => {
    const data = templateExportOf(
      template({
        TemplateTask: [
          {
            id: 6,
            templateId: 11,
            task: "Encrypt",
            description: "",
            order: 1,
            conditionFieldId: 2,
            conditionValues: ["Tablet"],
            assigneeId: null,
            dueAfterDays: null,
          },
        ],
      }),
    );
    expect(data.template.steps[0]?.condition).toBeNull();
  });

  it("drops a default value the field does not accept any more", () => {
    const [serial, type] = template().TemplateField;
    const data = templateExportOf(
      template({
        TemplateField: [serial!, { ...type!, defaultValue: "Tablet" }],
      }),
    );
    expect(data.template.fields[1]?.defaultValue).toBeNull();
    expect(templateExport.safeParse(data).success).toBe(true);
  });
});

describe("templateDefinition", () => {
  it("fills in defaults for a minimal file", () => {
    expect(templateDefinition.parse({ name: "Minimal" })).toEqual({
      name: "Minimal",
      description: null,
      needsSignature: false,
      fields: [],
      steps: [],
    });
  });

  it("rejects conditions on fields that are no choice field", () => {
    const result = templateDefinition.safeParse({
      name: "Broken",
      fields: [{ label: "Serial", type: "TEXT" }],
      steps: [{ title: "Step", condition: { field: 0, values: ["x"] } }],
    });
    expect(result.success).toBe(false);
  });

  it("rejects condition values that are no choice", () => {
    const result = templateDefinition.safeParse({
      name: "Broken",
      fields: [{ label: "Type", type: "SELECT", options: ["A"] }],
      steps: [{ title: "Step", condition: { field: 0, values: ["B"] } }],
    });
    expect(result.success).toBe(false);
  });

  it("reads files from before there were optional fields and due dates", () => {
    const definition = templateDefinition.parse({
      name: "Old",
      fields: [{ label: "Serial", type: "TEXT" }],
      steps: [{ title: "Step" }],
    });
    expect(definition.fields[0]).toMatchObject({
      required: true,
      defaultValue: null,
    });
    expect(definition.steps[0]).toMatchObject({ dueAfterDays: null });
  });

  it("requires choices for choice fields", () => {
    const result = templateDefinition.safeParse({
      name: "Broken",
      fields: [{ label: "Type", type: "SELECT" }],
    });
    expect(result.success).toBe(false);
  });
});

describe("createTemplateFromDefinition", () => {
  it("creates the template, its fields and its steps with conditions", async () => {
    let nextFieldId = 40;
    const tx = {
      template: { create: vi.fn(async () => ({ id: 90, teamId: 8 })) },
      templateField: { create: vi.fn(async () => ({ id: nextFieldId++ })) },
      templateTask: { createMany: vi.fn(async () => ({ count: 2 })) },
    };
    const definition = templateExportOf(template()).template;

    await createTemplateFromDefinition(tx as unknown as Tx, {
      teamId: 8,
      createdById: 3,
      definition: { ...definition, name: "Workstation (copy)" },
    });

    expect(tx.template.create).toHaveBeenCalledWith({
      data: {
        teamId: 8,
        createdById: 3,
        name: "Workstation (copy)",
        description: "New PC",
        needsSignature: true,
      },
    });
    expect(tx.templateField.create).toHaveBeenNthCalledWith(1, {
      data: {
        templateId: 90,
        label: "Serial",
        placeHolder: "e.g. 5CG",
        fieldType: "TEXT",
        options: Prisma.DbNull,
        required: false,
        defaultValue: null,
        order: 1,
      },
      select: { id: true },
    });
    expect(tx.templateField.create).toHaveBeenNthCalledWith(2, {
      data: expect.objectContaining({
        fieldType: "SELECT",
        options: ["Desktop", "Laptop"],
        required: true,
        defaultValue: "Laptop",
        order: 2,
      }) as unknown,
      select: { id: true },
    });
    expect(tx.templateTask.createMany).toHaveBeenCalledWith({
      data: [
        {
          templateId: 90,
          task: "Install",
          description: "",
          order: 1,
          conditionFieldId: null,
          conditionValues: Prisma.DbNull,
          dueAfterDays: 3,
        },
        {
          templateId: 90,
          task: "Encrypt",
          description: "BitLocker",
          order: 2,
          conditionFieldId: 41,
          conditionValues: ["Laptop"],
          dueAfterDays: null,
        },
      ],
    });
  });
});
