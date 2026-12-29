import { z } from "zod";
import { ProcessStatus, StepStatus } from "@prisma/client";
import { PROCESS_HISTORY_PAGE_SIZE } from "~/lib/process-history";
import { fieldValue, id, name, signatureDataUrl } from "./common";
import {
  CANCEL_REASON_MAX,
  SEARCH_QUERY_MAX,
  STEP_NOTE_MAX,
  TEMPLATE_ITEMS_MAX,
} from "./limits";
import { isoDate } from "./project";

/** Narrows the processes of a team down; every criterion given has to match. */
export const processFilter = z.object({
  teamId: id,
  status: z.nativeEnum(ProcessStatus).optional(),
  templateId: id.optional(),
  /** The responsible person; `null` for processes without one. */
  assigneeId: id.nullable().optional(),
  /** First and last day the process was started on, in the server's time zone. */
  startedFrom: isoDate.optional(),
  startedTo: isoDate.optional(),
  /** Words that all have to occur in the template, a value or a person. */
  query: z.string().trim().max(SEARCH_QUERY_MAX).optional(),
});
export type ProcessFilter = z.infer<typeof processFilter>;

export const findInstancesInput = processFilter.extend({
  /** By id, so by start: `desc` lists the newest process first. */
  order: z.enum(["asc", "desc"]).default("asc"),
  limit: z.number().int().min(1).max(100).default(50),
  cursor: id.nullish(),
});

/**
 * Values for fields of a template, e.g. those a schedule fills in. Whether a
 * value suits its field is checked against the template on the server.
 */
export const fieldValues = z
  .array(z.object({ fieldId: id, value: fieldValue }))
  .max(TEMPLATE_ITEMS_MAX)
  .refine(
    (values) =>
      new Set(values.map((value) => value.fieldId)).size === values.length,
    "Duplicate fields",
  );
export type FieldValues = z.infer<typeof fieldValues>;

export const createInstanceInput = z.object({
  teamId: id,
  templateId: id,
  /** A member of the team. */
  assigneeId: id.nullish(),
  dueDate: isoDate.nullish(),
  /** Start values by template field; the others start with their default. */
  values: fieldValues.optional(),
});
export type CreateInstanceInput = z.infer<typeof createInstanceInput>;

export const cancelReason = z.string().trim().min(1).max(CANCEL_REASON_MAX);

/** Completes, cancels (`reason` says why) or reopens a process. */
export const updateInstanceStateInput = z
  .object({
    id,
    value: z.nativeEnum(ProcessStatus),
    reason: cancelReason.optional(),
  })
  .superRefine((input, ctx) => {
    if (input.value === ProcessStatus.CANCELLED && !input.reason) {
      ctx.addIssue({
        code: "custom",
        path: ["reason"],
        message: "Required to cancel a process",
      });
    }
  });
export type UpdateInstanceStateInput = z.infer<typeof updateInstanceStateInput>;

/** Pages of a process' history, newest first; `cursor` is the last id seen. */
export const processHistoryInput = z.object({
  id,
  limit: z.number().int().min(1).max(100).default(PROCESS_HISTORY_PAGE_SIZE),
  cursor: id.nullish(),
});

/**
 * Assignee and due date of a process, or of one of its steps. Changes only
 * the given fields; `null` clears one.
 */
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

/**
 * Status, assignee and due date of a process, changed together: all or
 * nothing. Changes only the given fields; `reason` says why it is cancelled.
 */
export const updateInstanceInput = z
  .object({
    id,
    status: z.nativeEnum(ProcessStatus).optional(),
    reason: cancelReason.optional(),
    assigneeId: id.nullable().optional(),
    dueDate: isoDate.nullable().optional(),
  })
  .refine(
    (value) =>
      value.status !== undefined ||
      value.assigneeId !== undefined ||
      value.dueDate !== undefined,
    "Nothing to change",
  )
  .superRefine((input, ctx) => {
    if (input.status === ProcessStatus.CANCELLED && !input.reason) {
      ctx.addIssue({
        code: "custom",
        path: ["reason"],
        message: "Required to cancel a process",
      });
    }
  });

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
  /** Name of the person who signs. */
  signerName: name,
});
