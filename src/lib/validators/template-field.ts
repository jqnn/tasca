import { z } from "zod";
import { FieldType } from "@prisma/client";
import { id, label, order, placeHolder, reorderItems } from "./common";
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

function requireOptions(
  value: { fieldType: FieldType; options?: string[] | null },
  ctx: z.RefinementCtx,
) {
  if (value.fieldType === FieldType.SELECT && !value.options?.length) {
    ctx.addIssue({
      code: "custom",
      path: ["options"],
      message: "Required for SELECT fields",
    });
  }
}

export const createTemplateFieldInput = z
  .object({ ...templateFieldData, order, templateId: id })
  .superRefine(requireOptions);
export type CreateTemplateFieldInput = z.infer<typeof createTemplateFieldInput>;

export const updateTemplateFieldInput = z
  .object({ ...templateFieldData, id })
  .superRefine(requireOptions);
export type UpdateTemplateFieldInput = z.infer<typeof updateTemplateFieldInput>;

export const updateTemplateFieldOrderInput = z.object({
  templateId: id,
  fields: reorderItems,
});
