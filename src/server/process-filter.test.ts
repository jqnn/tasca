import { describe, expect, it } from "vitest";
import { processWhere } from "~/server/process-filter";

describe("processWhere", () => {
  it("only names the team without criteria", () => {
    expect(processWhere({ teamId: 7 })).toEqual({ teamId: 7 });
    expect(processWhere({ teamId: 7, query: "  " })).toEqual({ teamId: 7 });
  });

  it("combines status, template and assignee", () => {
    expect(
      processWhere({
        teamId: 7,
        status: "COMPLETED",
        templateId: 3,
        assigneeId: 4,
      }),
    ).toEqual({
      teamId: 7,
      status: "COMPLETED",
      templateId: 3,
      assigneeId: 4,
    });
  });

  it("finds processes nobody is responsible for", () => {
    expect(processWhere({ teamId: 7, assigneeId: null })).toEqual({
      teamId: 7,
      assigneeId: null,
    });
  });

  it("includes the whole first and last day, in the server's time zone", () => {
    expect(
      processWhere({
        teamId: 7,
        startedFrom: "2026-01-01",
        startedTo: "2026-12-31",
      }).createdAt,
    ).toEqual({ gte: new Date(2026, 0, 1), lt: new Date(2027, 0, 1) });
    expect(
      processWhere({ teamId: 7, startedFrom: "2026-03-15" }).createdAt,
    ).toEqual({ gte: new Date(2026, 2, 15) });
    expect(
      processWhere({ teamId: 7, startedTo: "2026-02-28" }).createdAt,
    ).toEqual({ lt: new Date(2026, 2, 1) });
  });

  it("requires every word, each in the template, a value or a person", () => {
    const { AND } = processWhere({ teamId: 7, query: "backup srv-01" });
    expect(AND).toHaveLength(2);
    const [first] = AND as { OR: object[] }[];
    expect(first!.OR).toContainEqual({
      template: { name: { contains: "backup" } },
    });
    expect(first!.OR).toContainEqual({
      InstanceField: { some: { value: { contains: "backup" } } },
    });
    expect(first!.OR).toContainEqual({
      assignee: {
        OR: [
          { displayName: { contains: "backup" } },
          { userName: { contains: "backup" } },
        ],
      },
    });
  });
});
