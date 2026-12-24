import { afterEach, describe, expect, it } from "vitest";
import {
  bucketActivity,
  startOfWeek,
  type TimeCounts,
  WEEK_COUNTING,
} from "~/lib/team-overview";

/** The entry a moment (in ms) is summed up in; the server does this in SQL. */
function countingTime(time: number) {
  const { firstMonday, week, sameFrom, sameTo, step } = WEEK_COUNTING;
  const seconds = Math.floor(time / 1000) - firstMonday;
  const sinceMonday = seconds % week;
  const start =
    sinceMonday >= sameFrom && sinceMonday < sameTo
      ? seconds - sinceMonday + sameFrom
      : seconds - (sinceMonday % step);
  return (start + firstMonday) * 1000;
}

/** Sums up moments like the server. */
function countTimes(times: Date[]): TimeCounts {
  const counts = new Map<number, number>();
  for (const date of times) {
    const time = countingTime(date.getTime());
    counts.set(time, (counts.get(time) ?? 0) + 1);
  }
  return [...counts];
}

describe("startOfWeek", () => {
  it("returns Monday 00:00 of the local week", () => {
    // Sunday, 13 Dec 2026
    const start = startOfWeek(new Date(2026, 11, 13, 18, 30));
    expect(start).toEqual(new Date(2026, 11, 7));
    // a Monday maps onto itself
    expect(startOfWeek(new Date(2026, 11, 7, 9))).toEqual(
      new Date(2026, 11, 7),
    );
  });
});

describe("bucketActivity", () => {
  const now = new Date(2026, 11, 12, 12); // Saturday

  it("returns one bucket per week, oldest first, ending with this week", () => {
    const weeks = bucketActivity({ started: [], completed: [] }, now, 3);
    expect(weeks.map((week) => week.start)).toEqual([
      new Date(2026, 10, 23),
      new Date(2026, 10, 30),
      new Date(2026, 11, 7),
    ]);
  });

  it("counts starts and completions in their own week", () => {
    const weeks = bucketActivity(
      {
        started: countTimes([
          new Date(2026, 10, 24), // two weeks ago
          new Date(2026, 11, 10), // this week
          new Date(2026, 9, 1), // before the window
        ]),
        completed: countTimes([
          new Date(2026, 11, 8), // this week
          new Date(2026, 11, 1), // last week
        ]),
      },
      now,
      3,
    );
    expect(weeks.map(({ started, completed }) => [started, completed])).toEqual(
      [
        [1, 0],
        [0, 1],
        [1, 1],
      ],
    );
  });
});

describe("WEEK_COUNTING", () => {
  const { TZ } = process.env;
  afterEach(() => {
    if (TZ === undefined) delete process.env.TZ;
    else process.env.TZ = TZ;
  });

  // every 7 minutes for five weeks, across the end of daylight saving time
  const times = Array.from(
    { length: (35 * 24 * 60) / 7 },
    (_, index) => new Date(Date.UTC(2026, 9, 8) + index * 7 * 60_000),
  );

  it.each([
    "UTC",
    "Europe/Berlin",
    "America/New_York",
    "Asia/Kathmandu", // UTC+5:45
    "Australia/Lord_Howe", // half an hour of daylight saving time
    "Pacific/Kiritimati", // UTC+14
    "Etc/GMT+12", // UTC-12
  ])("keeps every moment in its local week (%s)", (zone) => {
    process.env.TZ = zone;
    const perWeek = (counts: TimeCounts) => {
      const weeks = new Map<number, number>();
      for (const [time, count] of counts) {
        const week = startOfWeek(new Date(time)).getTime();
        weeks.set(week, (weeks.get(week) ?? 0) + count);
      }
      return weeks;
    };
    expect(perWeek(countTimes(times))).toEqual(
      perWeek(times.map((time) => [time.getTime(), 1])),
    );
  });

  it("returns far fewer entries than moments", () => {
    // at most 26 hours of quarter hours and one entry for the rest per week
    expect(times.length).toBe(7200);
    expect(countTimes(times).length).toBeLessThanOrEqual(6 * (26 * 4 + 1));
  });
});
