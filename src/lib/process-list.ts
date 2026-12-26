/**
 * The filters of a team's process list. They live in the address, so a
 * reload, a bookmark or the way back from a process keeps them. Client-safe.
 */
import { ProcessStatus } from "@prisma/client";
import { isIsoDate } from "~/lib/process-fields";
import { periodRange } from "~/lib/time-report";
import { INT_MAX, SEARCH_QUERY_MAX } from "~/lib/validators/limits";

export const PROCESS_PERIODS = [
  "thisMonth",
  "lastMonth",
  "thisYear",
  "lastYear",
] as const;
export type ProcessPeriod = (typeof PROCESS_PERIODS)[number];

export type ProcessListFilters = {
  status: ProcessStatus | "ALL";
  query: string;
  templateId: number | null;
  /** The responsible person, `"none"` for nobody, `null` for everyone. */
  assignee: number | "none" | null;
  /** When the processes were started; `null` for any time. */
  period: ProcessPeriod | "custom" | null;
  /** First and last day (`YYYY-MM-DD`) of a custom period; may be empty. */
  from: string;
  to: string;
};

export const NO_PROCESS_FILTERS: ProcessListFilters = {
  status: "OPEN",
  query: "",
  templateId: null,
  assignee: null,
  period: null,
  from: "",
  to: "",
};

type Params = { get: (name: string) => string | null };

function oneOf<T extends string>(value: string | null, values: readonly T[]) {
  return values.find((candidate) => candidate === value) ?? null;
}

function idOf(value: string | null) {
  const id = /^[1-9]\d{0,9}$/.test(value ?? "") ? Number(value) : null;
  return id !== null && id <= INT_MAX ? id : null;
}

const dayOf = (value: string | null) =>
  value !== null && isIsoDate(value) ? value : "";

/** Reads the filters from the address; anything unknown is left out. */
export function parseProcessFilters(params: Params): ProcessListFilters {
  const period = oneOf(params.get("period"), [...PROCESS_PERIODS, "custom"]);
  return {
    status:
      oneOf(params.get("status")?.toUpperCase() ?? null, [
        ...Object.values(ProcessStatus),
        "ALL",
      ]) ?? NO_PROCESS_FILTERS.status,
    query: (params.get("q") ?? "").trim().slice(0, SEARCH_QUERY_MAX),
    templateId: idOf(params.get("template")),
    assignee:
      params.get("person") === "none" ? "none" : idOf(params.get("person")),
    period,
    from: period === "custom" ? dayOf(params.get("from")) : "",
    to: period === "custom" ? dayOf(params.get("to")) : "",
  };
}

/** The filters as a query string (without `?`); empty for the default. */
export function processFilterParams(filters: ProcessListFilters) {
  const params = new URLSearchParams();
  if (filters.status !== NO_PROCESS_FILTERS.status) {
    params.set("status", filters.status.toLowerCase());
  }
  if (filters.query.trim() !== "") params.set("q", filters.query.trim());
  if (filters.templateId !== null) {
    params.set("template", String(filters.templateId));
  }
  if (filters.assignee !== null) {
    params.set("person", String(filters.assignee));
  }
  if (filters.period !== null) params.set("period", filters.period);
  if (filters.period === "custom") {
    if (filters.from) params.set("from", filters.from);
    if (filters.to) params.set("to", filters.to);
  }
  return params.toString();
}

/** Whether anything but the status and the search narrows the list down. */
export function hasProcessFilters(filters: ProcessListFilters) {
  return (
    filters.templateId !== null ||
    filters.assignee !== null ||
    filters.period !== null
  );
}

/** The input of `instance.findAll` and `instance.export` for the filters. */
export function processFilterInput(
  teamId: number,
  filters: ProcessListFilters,
  today = new Date(),
) {
  const range =
    filters.period === null
      ? null
      : filters.period === "custom"
        ? { from: filters.from, to: filters.to }
        : periodRange(filters.period, today);
  const query = filters.query.trim();
  return {
    teamId,
    ...(filters.status !== "ALL" && { status: filters.status }),
    ...(query !== "" && { query }),
    ...(filters.templateId !== null && { templateId: filters.templateId }),
    ...(filters.assignee !== null && {
      assigneeId: filters.assignee === "none" ? null : filters.assignee,
    }),
    ...(range?.from && { startedFrom: range.from }),
    ...(range?.to && { startedTo: range.to }),
  };
}

/** The first page of the list, newest first; requested by server and client. */
export function processListInput(teamId: number, filters: ProcessListFilters) {
  return {
    ...processFilterInput(teamId, filters),
    order: "desc" as const,
    limit: 50,
  };
}
