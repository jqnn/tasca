import { z } from "zod";
import { description, id, name } from "./common";

export const findTemplatesInput = z.object({
  teamId: id,
  /** Also deactivated templates (the template management); else only active. */
  includeInactive: z.boolean().optional(),
});

/** Deactivates a template (instead of deleting it) or activates it again. */
export const setTemplateActiveInput = z.object({ id, active: z.boolean() });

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
