import "server-only";

import type { db as appDb } from "~/server/db";
import { audit } from "~/server/audit";
import { createProcessFromTemplate } from "~/server/processes";
import {
  notifyProcessAssigned,
  notifyStepsAssigned,
} from "~/server/notifications";
import { emitWebhookEvent, processEventData } from "~/server/webhooks";
import {
  localToday,
  nextDay,
  nextOccurrence,
  type ScheduleRule,
} from "~/lib/process-schedule";

type Db = typeof appDb;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Schedules handled per run; the rest follow on the next tick. */
const SCHEDULES_PER_RUN = 100;

/**
 * Next day a schedule runs on, counted from `today`: today itself if it is
 * an occurrence (so a schedule created on the 1st for "every 1st" still runs
 * today), otherwise the next one.
 */
export function firstRunOn(
  rule: ScheduleRule,
  startDate: Date,
  now = new Date(),
) {
  return nextOccurrence(rule, startDate, localToday(now));
}

/**
 * Starts a process for every active schedule that is due and moves it to
 * its next occurrence. If several occurrences were missed (e.g. the server
 * was down), only one process is started. Safe to run on several instances
 * at once: a schedule is claimed by moving `nextRunOn` with a conditional
 * update, so each occurrence starts one process. Returns how many processes
 * were started. Never throws for a single failing schedule.
 */
export async function runProcessSchedules(db: Db, now = new Date()) {
  const today = localToday(now);
  const due = await db.processSchedule.findMany({
    // schedules of deactivated templates wait until it is activated again
    where: {
      active: true,
      nextRunOn: { lte: today },
      template: { active: true },
    },
    orderBy: [{ nextRunOn: "asc" }, { id: "asc" }],
    take: SCHEDULES_PER_RUN,
    include: { template: { select: { teamId: true } } },
  });

  let started = 0;
  for (const schedule of due) {
    try {
      const next = nextOccurrence(schedule, schedule.startDate, nextDay(today));
      const result = await db.$transaction(async (tx) => {
        const claimed = await tx.processSchedule.updateMany({
          where: {
            id: schedule.id,
            active: true,
            nextRunOn: schedule.nextRunOn,
          },
          data: { nextRunOn: next, lastRunAt: now },
        });
        if (claimed.count === 0) return null;

        // the assignee may have left the team since the schedule was set up
        const assigneeId =
          schedule.assigneeId !== null &&
          (await tx.teamMember.findUnique({
            where: {
              userId_teamId: {
                userId: schedule.assigneeId,
                teamId: schedule.template.teamId,
              },
            },
            select: { role: true },
          }))
            ? schedule.assigneeId
            : null;

        return createProcessFromTemplate(
          tx,
          {
            templateId: schedule.templateId,
            teamId: schedule.template.teamId,
            createdById: schedule.createdById,
            scheduleId: schedule.id,
            assigneeId,
            dueDate:
              schedule.dueAfterDays !== null
                ? new Date(today.getTime() + schedule.dueAfterDays * DAY_MS)
                : null,
          },
          now,
        );
      });
      if (!result) continue;

      started += 1;
      await audit(db, {
        action: "PROCESS_SCHEDULED",
        target: { id: result.instance.id, name: result.templateName },
        team: { id: result.instance.teamId },
        details: { scheduleId: schedule.id },
      });
      const notice = { instanceId: result.instance.id, actorId: null };
      if (result.instance.assigneeId !== null) {
        await notifyProcessAssigned(db, notice);
      }
      await notifyStepsAssigned(db, notice);
      emitWebhookEvent(db, "process.created", {
        teamId: result.instance.teamId,
        actorId: null,
        data: processEventData({
          ...result.instance,
          template: { name: result.templateName },
        }),
      });
    } catch (error) {
      console.error(
        `[schedules] Could not start the process of schedule ${schedule.id}:`,
        error,
      );
    }
  }
  return started;
}
