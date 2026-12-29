import { z } from "zod";
import {
  SCHEDULE_FREQUENCIES,
  SCHEDULE_INTERVAL_MAX,
} from "~/lib/process-schedule";
import { dueAfterDays, id } from "./common";
import { fieldValues } from "./instance";
import { isoDate } from "./project";

export const scheduleFrequency = z.enum(SCHEDULE_FREQUENCIES);
export const scheduleInterval = z
  .number()
  .int()
  .min(1)
  .max(SCHEDULE_INTERVAL_MAX);
/** ISO weekday, 1 (Monday) to 7 (Sunday). */
export const scheduleWeekday = z.number().int().min(1).max(7);
export const scheduleDayOfMonth = z.number().int().min(1).max(31);
export const scheduleMonth = z.number().int().min(1).max(12);

type RuleFields = {
  frequency: z.infer<typeof scheduleFrequency>;
  weekday?: number | null;
  dayOfMonth?: number | null;
  month?: number | null;
};

/** Reports the fields `frequency` needs but `rule` lacks. */
export function checkScheduleRule(rule: RuleFields, ctx: z.RefinementCtx) {
  const require = (field: "weekday" | "dayOfMonth" | "month") => {
    if (rule[field] == null) {
      ctx.addIssue({
        code: "custom",
        path: [field],
        message: `Required for ${rule.frequency} schedules`,
      });
    }
  };
  if (rule.frequency === "WEEKLY") require("weekday");
  if (rule.frequency === "MONTHLY") require("dayOfMonth");
  if (rule.frequency === "YEARLY") {
    require("month");
    require("dayOfMonth");
  }
}

/** When a recurring process starts; which fields apply depends on `frequency`. */
export const scheduleRule = z
  .object({
    frequency: scheduleFrequency,
    interval: scheduleInterval,
    weekday: scheduleWeekday.nullish(),
    dayOfMonth: scheduleDayOfMonth.nullish(),
    month: scheduleMonth.nullish(),
    startDate: isoDate,
  })
  .superRefine(checkScheduleRule);

export const findProcessSchedulesInput = z.object({ templateId: id });

/**
 * Assignee, due date and field values of the processes a schedule starts.
 * Omitted fields stay unchanged on updates; `null` clears them.
 */
const scheduleProcessDefaults = z.object({
  /** A member of the template's team. */
  assigneeId: id.nullish(),
  /** Due date of the started processes, in days after their start. */
  dueAfterDays: dueAfterDays.nullish(),
  /**
   * What the started processes have filled in, by template field, e.g. always
   * the same server. All values are replaced; fields left out (or empty)
   * start with the template's default.
   */
  values: fieldValues.optional(),
});

export const createProcessScheduleInput = scheduleRule
  .and(z.object({ templateId: id }))
  .and(scheduleProcessDefaults);
export type CreateProcessScheduleInput = z.infer<
  typeof createProcessScheduleInput
>;

export const updateProcessScheduleInput = scheduleRule
  .and(z.object({ id }))
  .and(scheduleProcessDefaults);

export const setProcessScheduleActiveInput = z.object({
  id,
  active: z.boolean(),
});
