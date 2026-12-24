import { z } from "zod";
import { InstanceStatus } from "@prisma/client";
import { PROJECT_STATUS_COLORS } from "~/lib/project-status";
import { description, id, name, reorderItems, task } from "./common";
import {
  COMMENT_MAX,
  STATUS_NAME_MAX,
  TASK_DESCRIPTION_MAX,
  TIME_ENTRY_MINUTES_MAX,
  TIME_ENTRY_NOTE_MAX,
  TIME_REPORT_MAX_DAYS,
} from "./limits";

/** Calendar day `YYYY-MM-DD` (no time, no time zone). */
export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected a date (YYYY-MM-DD)")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return (
      !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
    );
  }, "Invalid date");

/** Stored as `@db.Date`, i.e. midnight UTC of that day. */
export function isoDateToDate(value: string): Date {
  return new Date(`${value}T00:00:00Z`);
}

/** Inverse of {@link isoDateToDate}. */
export function dateToIsoDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

/** Multi-line task description. Not trimmed inside: line breaks are content. */
export const taskDescription = z.string().max(TASK_DESCRIPTION_MAX);

export const statusName = z.string().trim().min(1).max(STATUS_NAME_MAX);
export const statusColor = z.enum(PROJECT_STATUS_COLORS);

export const findProjectsInput = z.object({
  teamId: id,
  completed: z.boolean(),
});

export const createProjectInput = z.object({
  name,
  description: description.optional(),
  teamId: id,
  /** Template of the same team whose steps become the project's tasks. */
  templateId: id.nullish(),
});
export type CreateProjectInput = z.infer<typeof createProjectInput>;

export const createProjectTaskInput = z.object({
  task,
  description: taskDescription.nullish(),
  projectId: id,
  /** Defaults to the project's first open status. */
  statusId: id.optional(),
  editorId: id.nullish(),
  dueDate: isoDate.nullish(),
});
export type CreateProjectTaskInput = z.infer<typeof createProjectTaskInput>;

/** Changes only the fields that are given; `null` clears a field. */
export const updateProjectTaskInput = z.object({
  id,
  task: task.optional(),
  description: taskDescription.nullable().optional(),
  statusId: id.optional(),
  editorId: id.nullable().optional(),
  dueDate: isoDate.nullable().optional(),
});
export type UpdateProjectTaskInput = z.infer<typeof updateProjectTaskInput>;

export const updateProjectStateInput = z.object({
  id,
  value: z.nativeEnum(InstanceStatus),
});

/** Ticks a task off (first done status) or reopens it (first open status). */
export const updateProjectTaskStateInput = z.object({
  id,
  value: z.boolean(),
});

export const createProjectStatusInput = z.object({
  projectId: id,
  name: statusName,
  color: statusColor,
  done: z.boolean(),
});

export const updateProjectStatusInput = z.object({
  id,
  name: statusName.optional(),
  color: statusColor.optional(),
  done: z.boolean().optional(),
});

export const reorderProjectStatusesInput = z.object({
  projectId: id,
  items: reorderItems,
});

/** Duration of a time entry in whole minutes. */
export const timeEntryMinutes = z
  .number()
  .int()
  .min(1)
  .max(TIME_ENTRY_MINUTES_MAX);

/** Short note on a time entry; blank means none. */
export const timeEntryNote = z.string().trim().max(TIME_ENTRY_NOTE_MAX);

/** Books time on a task, for the calling user. */
export const createTimeEntryInput = z.object({
  taskId: id,
  minutes: timeEntryMinutes,
  /** Day the work was done. */
  date: isoDate,
  note: timeEntryNote.nullish(),
});
export type CreateTimeEntryInput = z.infer<typeof createTimeEntryInput>;

/** Changes only the fields that are given; `null` clears the note. */
export const updateTimeEntryInput = z.object({
  id,
  minutes: timeEntryMinutes.optional(),
  date: isoDate.optional(),
  note: timeEntryNote.nullable().optional(),
});
export type UpdateTimeEntryInput = z.infer<typeof updateTimeEntryInput>;

/** Comment text; surrounding whitespace is dropped, line breaks stay. */
export const commentBody = z.string().trim().min(1).max(COMMENT_MAX);

export const createTaskCommentInput = z.object({
  taskId: id,
  body: commentBody,
});

export const updateTaskCommentInput = z.object({
  id,
  body: commentBody,
});

/**
 * Time booked in a team between two days (both included), optionally only
 * on one project or by one person.
 */
export const timeReportInput = z
  .object({
    teamId: id,
    from: isoDate,
    to: isoDate,
    projectId: id.nullish(),
    userId: id.nullish(),
  })
  .refine((value) => value.from <= value.to, {
    message: "`from` must not be after `to`",
    path: ["to"],
  })
  .refine(
    (value) =>
      (isoDateToDate(value.to).getTime() -
        isoDateToDate(value.from).getTime()) /
        86_400_000 <
      TIME_REPORT_MAX_DAYS,
    {
      message: `At most ${TIME_REPORT_MAX_DAYS} days`,
      path: ["to"],
    },
  );
export type TimeReportInput = z.infer<typeof timeReportInput>;

/** One page of a report's entries; `cursor` is the last entry before it. */
export const timeReportPageInput = timeReportInput.safeExtend({
  cursor: z.object({ date: isoDate, id }).nullish(),
});
