import type { Prisma } from "@prisma/client";
import type { db as appDb } from "~/server/db";
import type { AuditAction } from "~/lib/audit";

export type { AuditAction } from "~/lib/audit";

/** Snapshot columns are VARCHAR(191). */
const NAME_MAX = 191;

function clip(value: string | null | undefined) {
  if (value == null) return value;
  return value.length > NAME_MAX ? value.slice(0, NAME_MAX) : value;
}

type AuditDb = Pick<typeof appDb, "auditLog" | "team" | "user">;

/** The caller of a tRPC procedure, as recorded in the log. */
export function actorOf(ctx: {
  user: { id: number };
  session: { user: { userName?: string | null } };
}) {
  return { id: ctx.user.id, name: ctx.session.user.userName ?? null };
}

export type AuditEntry = {
  action: AuditAction;
  actor?: { id: number | null; name?: string | null } | null;
  /** The affected object. `userId` looks up the user name. */
  target?: { id?: number | null; name?: string | null; userId?: number };
  /** Team the event belongs to; its name is looked up if not given. */
  team?: { id: number; name?: string | null };
  details?: Prisma.InputJsonValue;
};

/**
 * Writes an audit log entry. Best effort: a failing write is logged and
 * swallowed so it never fails the action that is being audited.
 */
export async function audit(database: AuditDb, entry: AuditEntry) {
  try {
    let targetId = entry.target?.id ?? null;
    let targetName = entry.target?.name ?? null;
    if (entry.target?.userId !== undefined) {
      targetId = entry.target.userId;
      targetName ??=
        (
          await database.user.findUnique({
            where: { id: entry.target.userId },
            select: { userName: true },
          })
        )?.userName ?? null;
    }

    let teamName = entry.team?.name ?? null;
    if (entry.team && entry.team.name === undefined) {
      teamName =
        (
          await database.team.findUnique({
            where: { id: entry.team.id },
            select: { name: true },
          })
        )?.name ?? null;
    }

    await database.auditLog.create({
      data: {
        action: entry.action,
        actorId: entry.actor?.id ?? null,
        actorName: clip(entry.actor?.name),
        targetId,
        targetName: clip(targetName),
        teamId: entry.team?.id ?? null,
        teamName: clip(teamName),
        details: entry.details,
      },
    });
  } catch (error) {
    if (!process.env.VITEST) {
      console.error(
        `[audit] Could not record ${entry.action}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
