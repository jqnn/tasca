/**
 * Time report helpers: periods, totals and the CSV export. Client-safe.
 */
import { localIsoDate } from "~/lib/project-status";

export const TIME_REPORT_PERIODS = [
  "thisWeek",
  "lastWeek",
  "thisMonth",
  "lastMonth",
  "thisYear",
] as const;
export type TimeReportPeriod = (typeof TIME_REPORT_PERIODS)[number];

/** First and last day (`YYYY-MM-DD`, local) of a period around `today`. */
export function periodRange(
  period: TimeReportPeriod,
  today = new Date(),
): { from: string; to: string } {
  const year = today.getFullYear();
  const month = today.getMonth();
  const day = (y: number, m: number, d: number) =>
    localIsoDate(new Date(y, m, d));
  // weeks start on Monday
  const weekday = (today.getDay() + 6) % 7;
  const monday = today.getDate() - weekday;

  switch (period) {
    case "thisWeek":
      return {
        from: day(year, month, monday),
        to: day(year, month, monday + 6),
      };
    case "lastWeek":
      return {
        from: day(year, month, monday - 7),
        to: day(year, month, monday - 1),
      };
    case "thisMonth":
      return { from: day(year, month, 1), to: day(year, month + 1, 0) };
    case "lastMonth":
      return { from: day(year, month - 1, 1), to: day(year, month, 0) };
    case "thisYear":
      return { from: day(year, 0, 1), to: day(year, 11, 31) };
  }
}

export type ReportEntry = {
  id: number;
  date: Date;
  minutes: number;
  note: string | null;
  user: { id: number; userName: string; displayName: string | null } | null;
  task: { id: number; task: string; project: { id: number; name: string } };
};

export type ReportTotal = {
  key: number | null;
  /** Null for time of a user who no longer exists. */
  name: string | null;
  minutes: number;
};

/** Minutes per group, largest first (ties by name). */
export function totalsBy<T extends { minutes: number }>(
  entries: readonly T[],
  group: (entry: T) => { key: number | null; name: string | null },
): ReportTotal[] {
  const totals = new Map<number | null, ReportTotal>();
  for (const entry of entries) {
    const { key, name } = group(entry);
    const total = totals.get(key) ?? { key, name, minutes: 0 };
    total.minutes += entry.minutes;
    totals.set(key, total);
  }
  return [...totals.values()].sort(
    (a, b) =>
      b.minutes - a.minutes || (a.name ?? "").localeCompare(b.name ?? ""),
  );
}

/** Time one user booked on one project. */
export type ReportSum = {
  projectId: number;
  userId: number | null;
  entries: number;
  minutes: number;
};

/** The report's figures: in total, per person and per project. */
export function sumTimeReport(
  sums: readonly ReportSum[],
  names: {
    projects: readonly { id: number; name: string }[];
    users: readonly {
      id: number;
      userName: string;
      displayName: string | null;
    }[];
  },
) {
  const projects = new Map(names.projects.map(({ id, name }) => [id, name]));
  const users = new Map(
    names.users.map((user) => [user.id, user.displayName ?? user.userName]),
  );
  return {
    entries: sums.reduce((total, sum) => total + sum.entries, 0),
    minutes: sums.reduce((total, sum) => total + sum.minutes, 0),
    byPerson: totalsBy(sums, ({ userId }) => ({
      key: userId,
      name: userId === null ? null : (users.get(userId) ?? null),
    })),
    byProject: totalsBy(sums, ({ projectId }) => ({
      key: projectId,
      name: projects.get(projectId) ?? null,
    })),
  };
}

function csvCell(value: string, separator: string) {
  return /["\r\n]/.test(value) || value.includes(separator)
    ? `"${value.replaceAll('"', '""')}"`
    : value;
}

/**
 * The entries as CSV. German uses `;` and a decimal comma, like spreadsheet
 * programs there expect; other languages use `,` and a decimal point. Starts
 * with a byte order mark so spreadsheets read it as UTF-8.
 */
export function timeReportCsv(
  entries: readonly ReportEntry[],
  options: {
    locale: string;
    headers: {
      date: string;
      person: string;
      project: string;
      task: string;
      minutes: string;
      hours: string;
      note: string;
    };
    unknownUser: string;
  },
) {
  const german = options.locale.toLowerCase().startsWith("de");
  const separator = german ? ";" : ",";
  const decimal = (value: number) => {
    const text = value.toFixed(2);
    return german ? text.replace(".", ",") : text;
  };
  const { headers } = options;
  const rows = [
    [
      headers.date,
      headers.person,
      headers.project,
      headers.task,
      headers.minutes,
      headers.hours,
      headers.note,
    ],
    ...entries.map((entry) => [
      entry.date.toISOString().slice(0, 10),
      entry.user
        ? (entry.user.displayName ?? entry.user.userName)
        : options.unknownUser,
      entry.task.project.name,
      entry.task.task,
      String(entry.minutes),
      decimal(entry.minutes / 60),
      entry.note ?? "",
    ]),
  ];
  return `﻿${rows
    .map((row) => row.map((cell) => csvCell(cell, separator)).join(separator))
    .join("\r\n")}\r\n`;
}
