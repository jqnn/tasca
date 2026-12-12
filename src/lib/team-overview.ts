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

/**
 * Counts started and completed processes per local week, oldest first, for
 * the `weeks` weeks up to and including the one `now` falls in.
 */
export function bucketActivity(
  rows: { createdAt: Date; closedAt: Date | null }[],
  now: Date = new Date(),
  weeks: number = OVERVIEW_ACTIVITY_WEEKS,
): ActivityWeek[] {
  const current = startOfWeek(now);
  const buckets: ActivityWeek[] = Array.from({ length: weeks }, (_, index) => {
    const start = new Date(current);
    start.setDate(start.getDate() - (weeks - 1 - index) * 7);
    return { start, started: 0, completed: 0 };
  });

  const indexOf = (date: Date) => {
    const week = startOfWeek(date).getTime();
    return buckets.findIndex((bucket) => bucket.start.getTime() === week);
  };

  for (const row of rows) {
    const started = indexOf(new Date(row.createdAt));
    if (started !== -1) buckets[started]!.started++;
    if (row.closedAt) {
      const completed = indexOf(new Date(row.closedAt));
      if (completed !== -1) buckets[completed]!.completed++;
    }
  }

  return buckets;
}
