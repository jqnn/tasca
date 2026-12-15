import { z } from "zod";
import { description, id, name } from "./common";

export const findTemplatesInput = z.object({ teamId: id });

export const createTemplateInput = z.object({
  teamId: id,
  name,
  description: description.nullable(),
  signature: z.boolean(),
});
export type CreateTemplateInput = z.infer<typeof createTemplateInput>;

export const updateTemplateInput = z.object({
  id,
  name,
  description: description.nullable(),
  signature: z.boolean(),
});
export type UpdateTemplateInput = z.infer<typeof updateTemplateInput>;
