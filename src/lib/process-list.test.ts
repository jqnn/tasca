import { describe, expect, it } from "vitest";
import {
  hasProcessFilters,
  NO_PROCESS_FILTERS,
  parseProcessFilters,
  processFilterInput,
  processFilterParams,
  type ProcessListFilters,
} from "~/lib/process-list";

const parse = (query: string) =>
  parseProcessFilters(new URLSearchParams(query));
const today = new Date(2026, 11, 16, 12, 0);

describe("filters in the address", () => {
  it("shows open processes without any", () => {
    expect(parse("")).toEqual(NO_PROCESS_FILTERS);
    expect(processFilterParams(NO_PROCESS_FILTERS)).toBe("");
  });

  it("reads back what it wrote", () => {
    const filters: ProcessListFilters[] = [
      { ...NO_PROCESS_FILTERS, status: "ALL", query: "SRV-01 & Backup" },
      { ...NO_PROCESS_FILTERS, status: "CANCELLED", assignee: "none" },
      {
        ...NO_PROCESS_FILTERS,
        status: "COMPLETED",
        templateId: 4,
        assignee: 12,
        period: "lastYear",
      },
      {
        ...NO_PROCESS_FILTERS,
        period: "custom",
        from: "2026-01-01",
        to: "2026-03-31",
      },
    ];
    for (const filter of filters) {
      expect(parse(processFilterParams(filter))).toEqual(filter);
    }
  });

  it("ignores what makes no sense", () => {
    expect(
      parse(
        "status=closed&template=abc&person=-1&period=never&from=2026-13-01&to=x",
      ),
    ).toEqual(NO_PROCESS_FILTERS);
    expect(parse("template=99999999999")).toEqual(NO_PROCESS_FILTERS);
    // days only count for a custom period
    expect(parse("period=thisYear&from=2026-01-01")).toMatchObject({
      period: "thisYear",
      from: "",
    });
    expect(parse(`q=${"x".repeat(500)}`).query).toHaveLength(64);
  });
});

describe("processFilterInput", () => {
  it("only has what narrows the list down", () => {
    expect(processFilterInput(7, NO_PROCESS_FILTERS, today)).toEqual({
      teamId: 7,
      status: "OPEN",
    });
    expect(
      processFilterInput(7, { ...NO_PROCESS_FILTERS, status: "ALL" }, today),
    ).toEqual({ teamId: 7 });
  });

  it("resolves the period, and nobody as assignee", () => {
    expect(
      processFilterInput(
        7,
        {
          ...NO_PROCESS_FILTERS,
          status: "COMPLETED",
          query: " backup ",
          templateId: 4,
          assignee: "none",
          period: "lastYear",
        },
        today,
      ),
    ).toEqual({
      teamId: 7,
      status: "COMPLETED",
      query: "backup",
      templateId: 4,
      assigneeId: null,
      startedFrom: "2025-01-01",
      startedTo: "2025-12-31",
    });
  });

  it("leaves a custom period open where no day is given", () => {
    expect(
      processFilterInput(
        7,
        { ...NO_PROCESS_FILTERS, period: "custom", from: "2026-02-01" },
        today,
      ),
    ).toEqual({ teamId: 7, status: "OPEN", startedFrom: "2026-02-01" });
  });
});

describe("hasProcessFilters", () => {
  it("counts neither the status nor the search", () => {
    expect(
      hasProcessFilters({ ...NO_PROCESS_FILTERS, status: "ALL", query: "x" }),
    ).toBe(false);
    expect(hasProcessFilters({ ...NO_PROCESS_FILTERS, assignee: 3 })).toBe(
      true,
    );
  });
});
