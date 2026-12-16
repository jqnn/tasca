import { z } from "zod";
import { InstanceStatus, StepStatus } from "@prisma/client";
import { fieldValue, id, signatureDataUrl } from "./common";
import { STEP_NOTE_MAX } from "./limits";
import { isoDate } from "./project";

export const findInstancesInput = z.object({
  teamId: id,
  completed: z.boolean(),
  limit: z.number().int().min(1).max(100).default(50),
  cursor: id.nullish(),
});

export const createInstanceInput = z.object({
  teamId: id,
  templateId: id,
  /** A member of the team. */
  assigneeId: id.nullish(),
  dueDate: isoDate.nullish(),
});
export type CreateInstanceInput = z.infer<typeof createInstanceInput>;

export const updateInstanceStateInput = z.object({
  id,
  value: z.nativeEnum(InstanceStatus),
});

/** Changes only the given fields; `null` clears one. */
export const updateInstanceDetailsInput = z
  .object({
    id,
    assigneeId: id.nullable().optional(),
    dueDate: isoDate.nullable().optional(),
  })
  .refine(
    (value) => value.assigneeId !== undefined || value.dueDate !== undefined,
    "Nothing to change",
  );
export type UpdateInstanceDetailsInput = z.infer<
  typeof updateInstanceDetailsInput
>;

export const updateInstanceValueInput = z.object({
  id,
  value: fieldValue,
});

/** Ticks a step off (`true`) or reopens it (`false`). */
export const updateInstanceTaskStateInput = z.object({
  id,
  value: z.boolean(),
});

/** Sets a step to open, completed or not applicable (SKIPPED). */
export const updateInstanceTaskStatusInput = z.object({
  id,
  status: z.nativeEnum(StepStatus),
});

/** Note of a step; an empty note removes it. */
export const stepNote = z.string().max(STEP_NOTE_MAX);

export const updateInstanceTaskNoteInput = z.object({
  id,
  note: stepNote,
});

export const updateSignatureInput = z.object({
  id,
  value: signatureDataUrl,
});
