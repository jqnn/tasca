import { z } from "zod";
import { FieldType } from "@prisma/client";
import {
  description,
  dueAfterDays,
  fieldValue,
  id,
  label,
  name,
  placeHolder,
  stepDescription,
  task,
} from "./common";
import { checkFieldData, fieldOption, fieldOptions } from "./template-field";
import { FIELD_OPTIONS_MAX, TEMPLATE_ITEMS_MAX } from "./limits";

/** `format` of an exported template file. */
export const TEMPLATE_EXPORT_FORMAT = "tasca.template";
/** Current `version` of the export format. */
export const TEMPLATE_EXPORT_VERSION = 1;

const exportedField = z
  .object({
    label,
    placeHolder: placeHolder.nullable().default(null),
    type: z.nativeEnum(FieldType),
    /** Choices; SELECT fields only. */
    options: fieldOptions.nullable().default(null),
    /** Whether a process can only be completed once the field is filled. */
    required: z.boolean().default(true),
    /** Value the field starts with in new processes. */
    defaultValue: fieldValue.nullable().default(null),
  })
  .superRefine((field, ctx) =>
    checkFieldData({ ...field, fieldType: field.type }, ctx),
  );

const exportedStep = z.object({
  title: task,
  description: stepDescription.default(""),
  /**
   * The step only applies while the field at index `field` of `fields` (a
   * SELECT field) holds one of `values`.
   */
  condition: z
    .object({
      field: z.number().int().min(0),
      values: z.array(fieldOption).min(1).max(FIELD_OPTIONS_MAX),
    })
    .nullable()
    .default(null),
  /** Due date of the step in new processes, in days after their start. */
  dueAfterDays: dueAfterDays.nullable().default(null),
});

/** A template's content, independent of any team or database id. */
export const templateDefinition = z
  .object({
    name,
    description: description.nullable().default(null),
    needsSignature: z.boolean().default(false),
    fields: z.array(exportedField).max(TEMPLATE_ITEMS_MAX).default([]),
    steps: z.array(exportedStep).max(TEMPLATE_ITEMS_MAX).default([]),
  })
  .superRefine((template, ctx) => {
    template.steps.forEach((step, index) => {
      if (!step.condition) return;
      const path = ["steps", index, "condition"];
      const field = template.fields[step.condition.field];
      if (field?.type !== FieldType.SELECT) {
        ctx.addIssue({
          code: "custom",
          path: [...path, "field"],
          message: "Must be the index of a SELECT field",
        });
        return;
      }
      const options = new Set(field.options);
      if (step.condition.values.some((value) => !options.has(value))) {
        ctx.addIssue({
          code: "custom",
          path: [...path, "values"],
          message: "Must be choices of the field",
        });
      }
    });
  });
export type TemplateDefinition = z.infer<typeof templateDefinition>;
export type TemplateDefinitionInput = z.input<typeof templateDefinition>;

/** Content of an exported template file. Unknown keys are ignored. */
export const templateExport = z.object({
  format: z.literal(TEMPLATE_EXPORT_FORMAT),
  version: z.literal(TEMPLATE_EXPORT_VERSION),
  template: templateDefinition,
});
export type TemplateExport = z.infer<typeof templateExport>;

/** Copies a template within its team or into another team. */
export const copyTemplateInput = z.object({
  id,
  /** Team the copy belongs to; may be the template's own team. */
  teamId: id,
  name,
});
export type CopyTemplateInput = z.infer<typeof copyTemplateInput>;

export const importTemplateInput = z.object({
  teamId: id,
  data: templateExport,
});
export type ImportTemplateInput = z.infer<typeof importTemplateInput>;
