import { z } from "zod";
import {
  dueAfterDays,
  id,
  order,
  reorderItems,
  stepDescription,
  task,
} from "./common";
import { fieldOption } from "./template-field";
import { FIELD_OPTIONS_MAX } from "./limits";

/**
 * Optional condition of a step: it only applies while the SELECT field
 * `fieldId` (of the same template) holds one of `values`.
 */
export const stepCondition = z
  .object({
    fieldId: id,
    values: z.array(fieldOption).min(1).max(FIELD_OPTIONS_MAX),
  })
  .nullable();
export type StepCondition = z.infer<typeof stepCondition>;

export const createTemplateTaskInput = z.object({
  task,
  description: stepDescription,
  order,
  templateId: id,
  condition: stepCondition.optional(),
  /** Who takes care of the step in new processes: a member of the team. */
  assigneeId: id.nullish(),
  /** Due date of the step in new processes, in days after their start. */
  dueAfterDays: dueAfterDays.nullish(),
});
export type CreateTemplateTaskInput = z.infer<typeof createTemplateTaskInput>;

export const updateTemplateTaskInput = z.object({
  id,
  task,
  description: stepDescription,
  condition: stepCondition,
  assigneeId: id.nullable(),
  dueAfterDays: dueAfterDays.nullable(),
});
export type UpdateTemplateTaskInput = z.infer<typeof updateTemplateTaskInput>;

export const updateTemplateTaskOrderInput = z.object({
  templateId: id,
  tasks: reorderItems,
});
