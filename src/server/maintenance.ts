import "server-only";

import type { db as appDb } from "~/server/db";
import { audit } from "~/server/audit";
import {
  getLastAuditPrune,
  getLastDirectorySync,
  getLastDueDigest,
  getSettings,
  setLastAuditPrune,
  setLastDueDigest,
} from "~/server/settings";
import { runDirectorySync } from "~/server/directory-sync";
import { runProcessSchedules } from "~/server/process-schedules";
import { isSetupComplete } from "~/server/setup";
import { sendDueDigests } from "~/server/notifications";
import { localToday } from "~/lib/process-schedule";

type Db = typeof appDb;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** How often the scheduler checks whether a job is due. */
const TICK_MS = 5 * 60 * 1000;
/** Delay of the first check after start, so start-up stays quick. */
const FIRST_TICK_MS = 60 * 1000;
/** Audit log retention is applied at most this often. */
const AUDIT_PRUNE_EVERY_MS = 6 * HOUR_MS;
/** Local hour from which the daily e-mail about due work goes out. */
const DUE_DIGEST_HOUR = 6;

const globalForMaintenance = globalThis as unknown as {
  tascaMaintenanceTimer: ReturnType<typeof setTimeout> | undefined;
};

/** Deletes audit log entries older than the configured retention. */
export async function pruneAuditLog(db: Db, retentionDays: number) {
  if (retentionDays <= 0) return 0;
  const before = new Date(Date.now() - retentionDays * DAY_MS);
  const { count } = await db.auditLog.deleteMany({
    where: { createdAt: { lt: before } },
  });
  await setLastAuditPrune(db, { at: new Date().toISOString(), deleted: count });
  if (count > 0) {
    await audit(db, {
      action: "AUDIT_LOG_PRUNED",
      details: { deleted: count, retentionDays },
    });
  }
  return count;
}

/** Deletes sessions that have expired; Better Auth only drops them when used. */
export async function pruneExpiredSessions(db: Db, now = Date.now()) {
  const { count } = await db.session.deleteMany({
    where: { expiresAt: { lt: new Date(now) } },
  });
  return count;
}

function isDue(last: string | null | undefined, everyMs: number, now: number) {
  if (!last) return true;
  const at = Date.parse(last);
  return Number.isNaN(at) || now - at >= everyMs;
}

/** Runs every job whose interval has passed. Never throws. */
export async function runMaintenance(db: Db, now = Date.now()) {
  try {
    const settings = await getSettings(db);

    if (settings.directorySyncEnabled) {
      const last = await getLastDirectorySync(db);
      if (
        isDue(
          last?.finishedAt,
          settings.directorySyncIntervalHours * HOUR_MS,
          now,
        )
      ) {
        await runDirectorySync(db, { trigger: "schedule" });
      }
    }

    if (settings.auditRetentionDays > 0) {
      const last = await getLastAuditPrune(db);
      if (isDue(last?.at, AUDIT_PRUNE_EVERY_MS, now)) {
        await pruneAuditLog(db, settings.auditRetentionDays);
      }
    }

    await pruneExpiredSessions(db, now);
  } catch (error) {
    console.error("[maintenance] Scheduled maintenance failed:", error);
  }

  // separate, so a failing directory sync does not hold up recurring processes
  try {
    await runProcessSchedules(db, new Date(now));
  } catch (error) {
    console.error("[maintenance] Recurring processes failed:", error);
  }

  // after the recurring processes, so today's due processes are included
  try {
    await runDueDigest(db, new Date(now));
  } catch (error) {
    console.error("[maintenance] Due e-mails failed:", error);
  }
}

/**
 * Sends the daily e-mail about due work once per day, from
 * {@link DUE_DIGEST_HOUR} o'clock (server time) on. Returns whether it ran.
 */
export async function runDueDigest(db: Db, now = new Date()) {
  if (now.getHours() < DUE_DIGEST_HOUR) return false;
  const today = localToday(now);
  const day = today.toISOString().slice(0, 10);
  if ((await getLastDueDigest(db)) === day) return false;
  // marked first: a failing SMTP server must not cause a mail storm
  await setLastDueDigest(db, day);
  await sendDueDigests(db, today);
  return true;
}

/** Skips the jobs until the setup page has created the schema and a user. */
async function runWhenSetUp(db: Db) {
  if (await isSetupComplete()) await runMaintenance(db);
}

/**
 * Checks periodically whether the directory sync or the audit log cleanup is
 * due (see the admin settings), starts due recurring processes and removes
 * expired sessions. The "last run"
 * timestamps live in the database, so a restart does not reset the intervals.
 */
export function startMaintenanceScheduler(db: Db) {
  // `next dev` may evaluate instrumentation more than once
  if (globalForMaintenance.tascaMaintenanceTimer) return;

  const schedule = (delay: number) => {
    globalForMaintenance.tascaMaintenanceTimer = setTimeout(() => {
      void runWhenSetUp(db).finally(() => schedule(TICK_MS));
    }, delay);
    // never keep the process alive just for maintenance
    globalForMaintenance.tascaMaintenanceTimer.unref?.();
  };
  schedule(FIRST_TICK_MS);
}
