import { z } from "zod";
import { description, id, order, reorderItems, task } from "./common";

export const createTemplateTaskInput = z.object({
  task,
  description,
  order,
  templateId: id,
});
export type CreateTemplateTaskInput = z.infer<typeof createTemplateTaskInput>;

export const updateTemplateTaskOrderInput = z.object({
  templateId: id,
  tasks: reorderItems,
});
