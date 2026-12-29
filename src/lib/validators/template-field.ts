import { z } from "zod";
import { FieldType } from "@prisma/client";
import { checkFieldValue } from "~/lib/process-fields";
import {
  fieldValue,
  id,
  label,
  order,
  placeHolder,
  reorderItems,
} from "./common";
import { FIELD_OPTION_MAX, FIELD_OPTIONS_MAX } from "./limits";

/** One choice of a SELECT field. */
export const fieldOption = z.string().trim().min(1).max(FIELD_OPTION_MAX);

/** Choices of a SELECT field: at least one, no duplicates. */
export const fieldOptions = z
  .array(fieldOption)
  .min(1)
  .max(FIELD_OPTIONS_MAX)
  .refine(
    (options) => new Set(options).size === options.length,
    "Duplicate options",
  );

const templateFieldData = {
  label,
  placeHolder: placeHolder.nullable(),
  fieldType: z.nativeEnum(FieldType),
  /** Required for SELECT fields, ignored for the other types. */
  options: fieldOptions.nullish(),
};

/**
 * A SELECT field needs options, and the value a field starts with has to be
 * one it accepts.
 */
export function checkFieldData(
  field: {
    fieldType: FieldType;
    options?: string[] | null;
    defaultValue: string | null;
  },
  ctx: z.RefinementCtx,
) {
  if (field.fieldType === FieldType.SELECT && !field.options?.length) {
    ctx.addIssue({
      code: "custom",
      path: ["options"],
      message: "Required for SELECT fields",
    });
  }
  const problem = checkFieldValue(
    { fieldType: field.fieldType, options: field.options },
    field.defaultValue ?? "",
  );
  if (problem) {
    ctx.addIssue({ code: "custom", path: ["defaultValue"], message: problem });
  }
}

export const createTemplateFieldInput = z
  .object({
    ...templateFieldData,
    /** Whether a process can only be completed once the field is filled. */
    required: z.boolean().default(true),
    /** Value the field starts with in new processes. */
    defaultValue: fieldValue.nullable().default(null),
    order,
    templateId: id,
  })
  .superRefine(checkFieldData);
export type CreateTemplateFieldInput = z.infer<typeof createTemplateFieldInput>;

export const updateTemplateFieldInput = z
  .object({
    ...templateFieldData,
    required: z.boolean(),
    defaultValue: fieldValue.nullable(),
    id,
  })
  .superRefine(checkFieldData);
export type UpdateTemplateFieldInput = z.infer<typeof updateTemplateFieldInput>;

export const updateTemplateFieldOrderInput = z.object({
  templateId: id,
  fields: reorderItems,
});
