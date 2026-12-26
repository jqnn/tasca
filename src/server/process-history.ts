import "server-only";

import type { Prisma } from "@prisma/client";
import type { ProcessEventType } from "~/lib/process-history";

type Tx = Prisma.TransactionClient;

/**
 * Fields save while someone is typing. Edits of the same thing by the same
 * person within this time become one entry, from the first value to the last.
 */
const MERGE_MS = 5 * 60 * 1000;

/** Entries about a value that changed from `oldValue` to `newValue`. */
const EDITS: ReadonlySet<ProcessEventType> = new Set([
  "FIELD_CHANGED",
  "STEP_NOTE_CHANGED",
  "STEP_ASSIGNEE_CHANGED",
  "STEP_DUE_DATE_CHANGED",
  "ASSIGNEE_CHANGED",
  "DUE_DATE_CHANGED",
]);

/** An empty value and no value are the same: nothing was entered. */
function valueOrNull(value: string | null | undefined) {
  return value == null || value.trim() === "" ? null : value;
}

/** A person as the history remembers them, whatever happens to their account. */
export function historyName(
  user: { displayName: string | null; userName: string } | null | undefined,
) {
  return user ? (user.displayName ?? user.userName) : null;
}

/** A `@db.Date` column as the history stores it. */
export function historyDay(date: Date | null) {
  return date ? date.toISOString().slice(0, 10) : null;
}

/**
 * Adds an entry to the history of a process. Call it in the transaction that
 * makes the change, so neither exists without the other. An edit that changes
 * nothing is left out, and quick edits of the same thing are merged (see
 * {@link MERGE_MS}).
 */
export async function recordProcessEvent(
  tx: Pick<Tx, "processEvent">,
  event: {
    instanceId: number;
    /** Who did it; `null` for the schedule that started the process. */
    userId: number | null;
    type: ProcessEventType;
    /** The process' field or step the entry is about. */
    target?: { id: number; name: string };
    oldValue?: string | null;
    newValue?: string | null;
  },
  now = new Date(),
) {
  const data = {
    instanceId: event.instanceId,
    userId: event.userId,
    type: event.type,
    targetId: event.target?.id ?? null,
    targetName: event.target?.name ?? null,
    oldValue: valueOrNull(event.oldValue),
    newValue: valueOrNull(event.newValue),
  };

  if (EDITS.has(event.type)) {
    if (data.oldValue === data.newValue) return;

    const last = await tx.processEvent.findFirst({
      where: { instanceId: event.instanceId },
      orderBy: { id: "desc" },
    });
    if (
      last?.type === data.type &&
      last.targetId === data.targetId &&
      last.userId === data.userId &&
      now.getTime() - last.createdAt.getTime() < MERGE_MS
    ) {
      if (last.oldValue === data.newValue) {
        // back to where it was: nothing has changed
        await tx.processEvent.delete({ where: { id: last.id } });
      } else {
        await tx.processEvent.update({
          where: { id: last.id },
          data: {
            newValue: data.newValue,
            targetName: data.targetName,
            createdAt: now,
          },
        });
      }
      return;
    }
  }

  await tx.processEvent.create({ data: { ...data, createdAt: now } });
}
