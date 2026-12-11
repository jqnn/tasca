import { z } from "zod";
import { FieldType } from "@prisma/client";
import { id, label, order, placeHolder, reorderItems } from "./common";

export const createTemplateFieldInput = z.object({
  label,
  placeHolder: placeHolder.nullable(),
  fieldType: z.nativeEnum(FieldType),
  order,
  templateId: id,
});
export type CreateTemplateFieldInput = z.infer<typeof createTemplateFieldInput>;

export const updateTemplateFieldOrderInput = z.object({
  templateId: id,
  fields: reorderItems,
});
