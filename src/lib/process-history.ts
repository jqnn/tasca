/**
 * What the history of a process records (`ProcessEvent.type`, see
 * `src/server/process-history.ts`). Client-safe.
 */
export const PROCESS_EVENT_TYPES = [
  "STARTED",
  /** Started by a schedule instead of a person. */
  "SCHEDULED",
  "FIELD_CHANGED",
  /** A field with a value left the process with a template update. */
  "FIELD_REMOVED",
  "STEP_COMPLETED",
  "STEP_SKIPPED",
  "STEP_REOPENED",
  "STEP_NOTE_CHANGED",
  "STEP_ASSIGNEE_CHANGED",
  "STEP_DUE_DATE_CHANGED",
  "ASSIGNEE_CHANGED",
  "DUE_DATE_CHANGED",
  /** `newValue` is the name of the person who signed. */
  "SIGNED",
  "COMPLETED",
  /** `newValue` is the reason. */
  "CANCELLED",
  "REOPENED",
  "TEMPLATE_UPDATED",
] as const;
export type ProcessEventType = (typeof PROCESS_EVENT_TYPES)[number];

export function isProcessEventType(type: string): type is ProcessEventType {
  return (PROCESS_EVENT_TYPES as readonly string[]).includes(type);
}

/** Entries of a process' history shown at once; more load on request. */
export const PROCESS_HISTORY_PAGE_SIZE = 20;
