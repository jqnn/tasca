/** Open processes older than this many days are flagged as stalled. */
export const OVERVIEW_STALE_DAYS = 14;
/** Window of the "completed recently" figure. */
export const OVERVIEW_COMPLETED_DAYS = 30;
/** Weeks shown in the activity chart. */
export const OVERVIEW_ACTIVITY_WEEKS = 8;
/** Rows shown per list on the overview. */
export const OVERVIEW_LIST_LIMIT = 5;

export type ActivityWeek = {
  /** Monday 00:00 (local time) the week starts on. */
  start: Date;
  started: number;
  completed: number;
};

/** Monday 00:00 of the (local) week `date` falls in. */
export function startOfWeek(date: Date): Date {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  // getDay(): 0 = Sunday … 6 = Saturday
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start;
}

/** Moments and how many processes fall on each: `[time in ms, count]`. */
export type TimeCounts = [time: number, count: number][];

const HOUR = 60 * 60;

/**
 * How moments are summed up without changing the local week they fall in, in
 * any time zone, so the browser gets a few counts instead of one row per
 * process. In seconds; weeks are counted from `firstMonday`.
 *
 * Weeks start between Sunday 10:00 UTC (UTC+14) and Monday 12:00 UTC
 * (UTC-12). The rest of a week, `sameFrom` to `sameTo`, belongs to the same
 * week everywhere and becomes one entry at its start. In between, every `step`
 * is kept apart: UTC offsets are multiples of a quarter of an hour.
 */
export const WEEK_COUNTING = {
  /** Monday, 5 January 1970, 00:00 UTC. */
  firstMonday: 4 * 24 * HOUR,
  week: 7 * 24 * HOUR,
  sameFrom: 12 * HOUR,
  sameTo: (7 * 24 - 14) * HOUR,
  step: HOUR / 4,
} as const;

/**
 * Counts started and completed processes per local week, oldest first, for
 * the `weeks` weeks up to and including the one `now` falls in.
 */
export function bucketActivity(
  activity: { started: TimeCounts; completed: TimeCounts },
  now: Date = new Date(),
  weeks: number = OVERVIEW_ACTIVITY_WEEKS,
): ActivityWeek[] {
  const current = startOfWeek(now);
  const buckets: ActivityWeek[] = Array.from({ length: weeks }, (_, index) => {
    const start = new Date(current);
    start.setDate(start.getDate() - (weeks - 1 - index) * 7);
    return { start, started: 0, completed: 0 };
  });

  for (const kind of ["started", "completed"] as const) {
    for (const [time, count] of activity[kind]) {
      const week = startOfWeek(new Date(time)).getTime();
      const bucket = buckets.find(({ start }) => start.getTime() === week);
      if (bucket) bucket[kind] += count;
    }
  }

  return buckets;
}
