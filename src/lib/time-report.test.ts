import { describe, expect, it } from "vitest";
import {
  periodRange,
  sumTimeReport,
  timeReportCsv,
  totalsBy,
  type ReportEntry,
} from "~/lib/time-report";

// Wednesday, 16 December 2026
const today = new Date(2026, 11, 16, 12, 0);

const entry = (overrides: Partial<ReportEntry> = {}): ReportEntry => ({
  id: 1,
  date: new Date("2026-12-14T00:00:00Z"),
  minutes: 90,
  note: null,
  user: { id: 5, userName: "lena", displayName: "Lena Krause" },
  task: { id: 9, task: "Order boxes", project: { id: 4, name: "Office move" } },
  ...overrides,
});

const headers = {
  date: "Date",
  person: "Person",
  project: "Project",
  task: "Task",
  minutes: "Minutes",
  hours: "Hours",
  note: "Note",
};

describe("periodRange", () => {
  it("starts weeks on Monday", () => {
    expect(periodRange("thisWeek", today)).toEqual({
      from: "2026-12-14",
      to: "2026-12-20",
    });
    expect(periodRange("lastWeek", today)).toEqual({
      from: "2026-12-07",
      to: "2026-12-13",
    });
  });

  it("covers whole months and years", () => {
    expect(periodRange("thisMonth", today)).toEqual({
      from: "2026-12-01",
      to: "2026-12-31",
    });
    expect(periodRange("lastMonth", today)).toEqual({
      from: "2026-11-01",
      to: "2026-11-30",
    });
    expect(periodRange("lastMonth", new Date(2027, 0, 10))).toEqual({
      from: "2026-12-01",
      to: "2026-12-31",
    });
    expect(periodRange("thisYear", today)).toEqual({
      from: "2026-01-01",
      to: "2026-12-31",
    });
    expect(periodRange("lastYear", today)).toEqual({
      from: "2025-01-01",
      to: "2025-12-31",
    });
  });

  it("handles a Sunday", () => {
    expect(periodRange("thisWeek", new Date(2026, 11, 20))).toEqual({
      from: "2026-12-14",
      to: "2026-12-20",
    });
  });
});

describe("totalsBy", () => {
  it("adds up minutes per group, largest first", () => {
    const totals = totalsBy(
      [
        entry({ minutes: 30 }),
        entry({ id: 2, minutes: 60, user: null }),
        entry({ id: 3, minutes: 45 }),
      ],
      (item) => ({
        key: item.user?.id ?? null,
        name: item.user?.userName ?? "?",
      }),
    );
    expect(totals).toEqual([
      { key: 5, name: "lena", minutes: 75 },
      { key: null, name: "?", minutes: 60 },
    ]);
  });
});

describe("sumTimeReport", () => {
  it("adds up in total, per person and per project", () => {
    expect(
      sumTimeReport(
        [
          { projectId: 4, userId: 5, entries: 2, minutes: 90 },
          { projectId: 6, userId: 5, entries: 1, minutes: 30 },
          { projectId: 6, userId: null, entries: 1, minutes: 200 },
        ],
        {
          projects: [
            { id: 4, name: "Office move" },
            { id: 6, name: "Backup" },
          ],
          users: [{ id: 5, userName: "lena", displayName: "Lena Krause" }],
        },
      ),
    ).toEqual({
      entries: 4,
      minutes: 320,
      byPerson: [
        { key: null, name: null, minutes: 200 },
        { key: 5, name: "Lena Krause", minutes: 120 },
      ],
      byProject: [
        { key: 6, name: "Backup", minutes: 230 },
        { key: 4, name: "Office move", minutes: 90 },
      ],
    });
  });

  it("is empty without entries", () => {
    expect(sumTimeReport([], { projects: [], users: [] })).toEqual({
      entries: 0,
      minutes: 0,
      byPerson: [],
      byProject: [],
    });
  });
});

describe("timeReportCsv", () => {
  it("writes English CSV with a decimal point", () => {
    const csv = timeReportCsv([entry({ note: 'Said "yes", ok' })], {
      locale: "en-US",
      headers,
      unknownUser: "Unknown",
    });
    expect(csv).toBe(
      "﻿Date,Person,Project,Task,Minutes,Hours,Note\r\n" +
        '2026-12-14,Lena Krause,Office move,Order boxes,90,1.50,"Said ""yes"", ok"\r\n',
    );
  });

  it("writes German CSV with semicolons and a decimal comma", () => {
    const csv = timeReportCsv([entry({ minutes: 20, user: null })], {
      locale: "de-DE",
      headers,
      unknownUser: "Unbekannt",
    });
    expect(csv.split("\r\n")[1]).toBe(
      "2026-12-14;Unbekannt;Office move;Order boxes;20;0,33;",
    );
  });
});
