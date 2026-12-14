/**
 * Recurrence rules of process schedules (see the `ProcessSchedule` model):
 * which calendar days a recurring process is started on. Client-safe, no
 * server imports.
 *
 * Days are `Date`s at midnight UTC, like `@db.Date` columns (see
 * `isoDateToDate`). Only the calendar day matters; which day "today" is
 * comes from {@link localToday}.
 */

export const SCHEDULE_FREQUENCIES = [
  "DAILY",
  "WEEKLY",
  "MONTHLY",
  "YEARLY",
] as const;
export type ScheduleFrequency = (typeof SCHEDULE_FREQUENCIES)[number];

/** Largest "every N days/weeks/months/years". */
export const SCHEDULE_INTERVAL_MAX = 365;

export type ScheduleRule = {
  frequency: ScheduleFrequency;
  interval: number;
  /** WEEKLY: ISO weekday, 1 (Monday) to 7 (Sunday). */
  weekday?: number | null;
  /** MONTHLY and YEARLY: 1 to 31, clamped to the month's last day. */
  dayOfMonth?: number | null;
  /** YEARLY: 1 (January) to 12. */
  month?: number | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

function utcDay(year: number, monthIndex: number, day: number) {
  return new Date(Date.UTC(year, monthIndex, day));
}

function addDays(date: Date, days: number) {
  return new Date(date.getTime() + days * DAY_MS);
}

function daysBetween(from: Date, to: Date) {
  return Math.round((to.getTime() - from.getTime()) / DAY_MS);
}

function daysInMonth(year: number, monthIndex: number) {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/** The `day` of a month, or its last day if the month is shorter. */
function dayInMonth(year: number, monthIndex: number, day: number) {
  return utcDay(year, monthIndex, Math.min(day, daysInMonth(year, monthIndex)));
}

/** ISO weekday (1 = Monday … 7 = Sunday) of a day. */
export function isoWeekday(date: Date) {
  return ((date.getUTCDay() + 6) % 7) + 1;
}

/** Strips the time: midnight UTC of the same UTC day. */
export function startOfUtcDay(date: Date) {
  return utcDay(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

/**
 * Today in the server's time zone (`TZ`), as midnight UTC of that calendar
 * day. A schedule set to the 1st thus runs on the 1st local time.
 */
export function localToday(now: Date = new Date()) {
  return utcDay(now.getFullYear(), now.getMonth(), now.getDate());
}

/**
 * First day on or after `from` (and never before `start`) on which the rule
 * starts a process. Intervals are counted from `start`: "every 2 weeks on
 * Monday" runs on the first Monday on or after `start`, then every 14 days.
 */
export function nextOccurrence(
  rule: ScheduleRule,
  start: Date,
  from: Date,
): Date {
  const begin = startOfUtcDay(start);
  const target = startOfUtcDay(from) < begin ? begin : startOfUtcDay(from);
  const interval = Math.max(1, Math.floor(rule.interval));

  switch (rule.frequency) {
    case "DAILY": {
      const steps = Math.ceil(daysBetween(begin, target) / interval);
      return addDays(begin, steps * interval);
    }

    case "WEEKLY": {
      const weekday = rule.weekday ?? isoWeekday(begin);
      const first = addDays(begin, (weekday - isoWeekday(begin) + 7) % 7);
      if (target <= first) return first;
      const period = 7 * interval;
      const steps = Math.ceil(daysBetween(first, target) / period);
      return addDays(first, steps * period);
    }

    case "MONTHLY": {
      const day = rule.dayOfMonth ?? begin.getUTCDate();
      const startMonth = begin.getUTCFullYear() * 12 + begin.getUTCMonth();
      const targetMonth = target.getUTCFullYear() * 12 + target.getUTCMonth();
      let steps = Math.max(
        0,
        Math.floor((targetMonth - startMonth) / interval),
      );
      // at most two more steps: the target's month may already be past `day`
      for (;;) {
        const month = startMonth + steps * interval;
        const date = dayInMonth(Math.floor(month / 12), month % 12, day);
        if (date >= target && date >= begin) return date;
        steps += 1;
      }
    }

    case "YEARLY": {
      const monthIndex = (rule.month ?? begin.getUTCMonth() + 1) - 1;
      const day = rule.dayOfMonth ?? begin.getUTCDate();
      const startYear = begin.getUTCFullYear();
      let steps = Math.max(
        0,
        Math.floor((target.getUTCFullYear() - startYear) / interval),
      );
      for (;;) {
        const date = dayInMonth(startYear + steps * interval, monthIndex, day);
        if (date >= target && date >= begin) return date;
        steps += 1;
      }
    }
  }
}

/**
 * Keeps only the fields the frequency uses, so a rule switched from weekly
 * to monthly does not keep a stale weekday.
 */
export function normalizeRule<T extends ScheduleRule>(rule: T) {
  return {
    frequency: rule.frequency,
    interval: rule.interval,
    weekday: rule.frequency === "WEEKLY" ? (rule.weekday ?? null) : null,
    dayOfMonth:
      rule.frequency === "MONTHLY" || rule.frequency === "YEARLY"
        ? (rule.dayOfMonth ?? null)
        : null,
    month: rule.frequency === "YEARLY" ? (rule.month ?? null) : null,
  };
}

/** The next `count` days the rule runs on, starting at `from`. */
export function upcomingOccurrences(
  rule: ScheduleRule,
  start: Date,
  from: Date,
  count: number,
) {
  const result: Date[] = [];
  let cursor = from;
  for (let index = 0; index < count; index += 1) {
    const next = nextOccurrence(rule, start, cursor);
    result.push(next);
    cursor = addDays(next, 1);
  }
  return result;
}

/** The day after `date`. */
export function nextDay(date: Date) {
  return addDays(startOfUtcDay(date), 1);
}
