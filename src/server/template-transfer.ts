import "server-only";

import { Prisma } from "@prisma/client";
import { initialFieldValue, stringList } from "~/lib/process-fields";
import {
  TEMPLATE_EXPORT_FORMAT,
  TEMPLATE_EXPORT_VERSION,
  type TemplateDefinition,
  type TemplateExport,
} from "~/lib/validators/template-transfer";

type Tx = Prisma.TransactionClient;

/** What `templateDefinitionOf` needs of a template. */
export const templateTransferInclude = {
  TemplateField: { orderBy: [{ order: "asc" }, { id: "asc" }] },
  TemplateTask: { orderBy: [{ order: "asc" }, { id: "asc" }] },
} satisfies Prisma.TemplateInclude;

type TemplateWithContent = Prisma.TemplateGetPayload<{
  include: typeof templateTransferInclude;
}>;

/**
 * The content of a template without database ids: conditions refer to their
 * field by its position. Conditions on fields that are no SELECT field (any
 * more), and condition values that are no choice (any more), are dropped.
 * The assignees of steps are left out: they belong to the template's team.
 */
export function templateDefinitionOf(
  template: TemplateWithContent,
): TemplateDefinition {
  const fields = template.TemplateField.map((field) => ({
    label: field.label,
    placeHolder: field.placeHolder,
    type: field.fieldType,
    options: field.fieldType === "SELECT" ? stringList(field.options) : null,
    required: field.required,
    // left out if the field does not accept it (any more)
    defaultValue: initialFieldValue(field, field.defaultValue) || null,
  }));
  const fieldIndex = new Map(
    template.TemplateField.map((field, index) => [field.id, index]),
  );

  return {
    name: template.name,
    description: template.description,
    needsSignature: template.needsSignature,
    fields,
    steps: template.TemplateTask.map((task) => {
      const index =
        task.conditionFieldId === null
          ? undefined
          : fieldIndex.get(task.conditionFieldId);
      const options = index === undefined ? null : fields[index]?.options;
      const values = options
        ? stringList(task.conditionValues).filter((value) =>
            options.includes(value),
          )
        : [];
      return {
        title: task.task,
        description: task.description,
        condition:
          index !== undefined && values.length > 0
            ? { field: index, values }
            : null,
        dueAfterDays: task.dueAfterDays,
      };
    }),
  };
}

/** The content of an exported template file. */
export function templateExportOf(
  template: TemplateWithContent,
): TemplateExport {
  return {
    format: TEMPLATE_EXPORT_FORMAT,
    version: TEMPLATE_EXPORT_VERSION,
    template: templateDefinitionOf(template),
  };
}

/**
 * Creates a template with the given content in `teamId`. Run it in a
 * transaction; the definition must be valid (see `templateDefinition`).
 */
export async function createTemplateFromDefinition(
  tx: Tx,
  input: {
    teamId: number;
    createdById: number;
    definition: TemplateDefinition;
  },
) {
  const { definition } = input;
  const template = await tx.template.create({
    data: {
      teamId: input.teamId,
      createdById: input.createdById,
      name: definition.name,
      description: definition.description,
      needsSignature: definition.needsSignature,
    },
  });

  // created one by one: conditions need the ids of their fields
  const fieldIds: number[] = [];
  for (const [index, field] of definition.fields.entries()) {
    const created = await tx.templateField.create({
      data: {
        templateId: template.id,
        label: field.label,
        placeHolder: field.placeHolder,
        fieldType: field.type,
        options:
          field.type === "SELECT" && field.options?.length
            ? field.options
            : Prisma.DbNull,
        required: field.required,
        defaultValue: field.defaultValue,
        order: index + 1,
      },
      select: { id: true },
    });
    fieldIds.push(created.id);
  }

  if (definition.steps.length > 0) {
    await tx.templateTask.createMany({
      data: definition.steps.map((step, index) => {
        const conditionFieldId = step.condition
          ? (fieldIds[step.condition.field] ?? null)
          : null;
        return {
          templateId: template.id,
          task: step.title,
          description: step.description,
          order: index + 1,
          conditionFieldId,
          conditionValues:
            conditionFieldId !== null && step.condition
              ? step.condition.values
              : Prisma.DbNull,
          dueAfterDays: step.dueAfterDays,
        };
      }),
    });
  }

  return template;
}
