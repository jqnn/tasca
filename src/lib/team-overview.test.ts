import { describe, expect, it } from "vitest";
import { bucketActivity, startOfWeek } from "~/lib/team-overview";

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
    const weeks = bucketActivity([], now, 3);
    expect(weeks.map((week) => week.start)).toEqual([
      new Date(2026, 10, 23),
      new Date(2026, 10, 30),
      new Date(2026, 11, 7),
    ]);
  });

  it("counts starts and completions in their own week", () => {
    const weeks = bucketActivity(
      [
        // started two weeks ago, completed this week
        { createdAt: new Date(2026, 10, 24), closedAt: new Date(2026, 11, 8) },
        // started this week, still open
        { createdAt: new Date(2026, 11, 10), closedAt: null },
        // started before the window, completed last week
        { createdAt: new Date(2026, 9, 1), closedAt: new Date(2026, 11, 1) },
      ],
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
