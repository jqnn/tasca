import { describe, expect, it } from "vitest";
import {
  isoWeekday,
  localToday,
  nextOccurrence,
  normalizeRule,
  upcomingOccurrences,
  type ScheduleRule,
} from "~/lib/process-schedule";

const day = (value: string) => new Date(`${value}T00:00:00Z`);
const iso = (date: Date) => date.toISOString().slice(0, 10);

function next(rule: ScheduleRule, start: string, from: string) {
  return iso(nextOccurrence(rule, day(start), day(from)));
}

function upcoming(rule: ScheduleRule, start: string, from: string, n = 4) {
  return upcomingOccurrences(rule, day(start), day(from), n).map(iso);
}

describe("nextOccurrence", () => {
  it("never returns a day before the start", () => {
    const rule: ScheduleRule = { frequency: "DAILY", interval: 1 };
    expect(next(rule, "2027-03-10", "2027-01-01")).toBe("2027-03-10");
  });

  it("returns `from` itself when it is an occurrence", () => {
    const rule: ScheduleRule = {
      frequency: "MONTHLY",
      interval: 1,
      dayOfMonth: 1,
    };
    expect(next(rule, "2027-01-01", "2027-02-01")).toBe("2027-02-01");
  });

  it("counts daily intervals from the start", () => {
    const rule: ScheduleRule = { frequency: "DAILY", interval: 3 };
    expect(upcoming(rule, "2027-01-01", "2027-01-02")).toEqual([
      "2027-01-04",
      "2027-01-07",
      "2027-01-10",
      "2027-01-13",
    ]);
  });

  it("runs weekly on the chosen weekday", () => {
    // 2027-01-01 is a Friday
    const rule: ScheduleRule = { frequency: "WEEKLY", interval: 1, weekday: 1 };
    expect(upcoming(rule, "2027-01-01", "2027-01-01", 3)).toEqual([
      "2027-01-04",
      "2027-01-11",
      "2027-01-18",
    ]);
  });

  it("runs every other week counted from the first occurrence", () => {
    const rule: ScheduleRule = { frequency: "WEEKLY", interval: 2, weekday: 5 };
    expect(upcoming(rule, "2027-01-01", "2027-01-02", 3)).toEqual([
      "2027-01-15",
      "2027-01-29",
      "2027-02-12",
    ]);
  });

  it("runs monthly on the 1st", () => {
    const rule: ScheduleRule = {
      frequency: "MONTHLY",
      interval: 1,
      dayOfMonth: 1,
    };
    expect(upcoming(rule, "2026-12-13", "2026-12-13")).toEqual([
      "2027-01-01",
      "2027-02-01",
      "2027-03-01",
      "2027-04-01",
    ]);
  });

  it("uses the last day of shorter months", () => {
    const rule: ScheduleRule = {
      frequency: "MONTHLY",
      interval: 1,
      dayOfMonth: 31,
    };
    expect(upcoming(rule, "2028-01-01", "2028-01-01")).toEqual([
      "2028-01-31",
      "2028-02-29",
      "2028-03-31",
      "2028-04-30",
    ]);
  });

  it("runs quarterly counted from the start month", () => {
    const rule: ScheduleRule = {
      frequency: "MONTHLY",
      interval: 3,
      dayOfMonth: 15,
    };
    // the start is past the 15th, so the first run is three months later
    expect(upcoming(rule, "2027-02-20", "2027-02-20", 3)).toEqual([
      "2027-05-15",
      "2027-08-15",
      "2027-11-15",
    ]);
    expect(next(rule, "2027-02-20", "2027-12-01")).toBe("2028-02-15");
  });

  it("runs yearly on a fixed date and clamps 29 February", () => {
    const rule: ScheduleRule = {
      frequency: "YEARLY",
      interval: 1,
      month: 2,
      dayOfMonth: 29,
    };
    expect(upcoming(rule, "2027-01-01", "2027-01-01", 3)).toEqual([
      "2027-02-28",
      "2028-02-29",
      "2029-02-28",
    ]);
  });

  it("skips this year's date once it has passed", () => {
    const rule: ScheduleRule = {
      frequency: "YEARLY",
      interval: 2,
      month: 3,
      dayOfMonth: 1,
    };
    expect(upcoming(rule, "2027-06-01", "2027-06-01", 2)).toEqual([
      "2029-03-01",
      "2031-03-01",
    ]);
  });
});

describe("helpers", () => {
  it("isoWeekday counts Monday as 1 and Sunday as 7", () => {
    expect(isoWeekday(day("2027-01-04"))).toBe(1);
    expect(isoWeekday(day("2027-01-10"))).toBe(7);
  });

  it("localToday keeps the local calendar day", () => {
    const now = new Date(2027, 0, 1, 23, 59);
    expect(iso(localToday(now))).toBe("2027-01-01");
  });

  it("normalizeRule drops fields the frequency does not use", () => {
    expect(
      normalizeRule({
        frequency: "WEEKLY",
        interval: 1,
        weekday: 3,
        dayOfMonth: 5,
        month: 2,
      }),
    ).toEqual({
      frequency: "WEEKLY",
      interval: 1,
      weekday: 3,
      dayOfMonth: null,
      month: null,
    });
  });
});
