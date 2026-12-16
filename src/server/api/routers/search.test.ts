import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMockDb, createTestCaller } from "~/test/router-helpers";

vi.mock("~/server/auth", () => ({ auth: vi.fn() }));
vi.mock("~/server/db", () => ({ db: {} }));

const models = {
  teamMember: ["findMany"],
  instanceTemplate: ["findMany"],
  project: ["findMany"],
  projectTask: ["findMany"],
  template: ["findMany"],
};

let mock: ReturnType<typeof createMockDb>;

type FindManyArgs = {
  where: {
    teamId?: unknown;
    project?: unknown;
    AND?: { OR: unknown[] }[];
  };
};

/** The arguments of the first `findMany` call on `model`. */
function findManyArgs(model: string) {
  return mock.db[model]!.findMany!.mock.calls[0]?.[0] as FindManyArgs;
}

const team = (id: number, name: string) => ({
  id,
  name,
  personal: false,
});

beforeEach(() => {
  mock = createMockDb(models);
  mock.db.teamMember!.findMany!.mockResolvedValue([
    { role: "MEMBER", team: team(1, "Ops Berlin") },
    { role: "ADMINISTRATOR", team: team(2, "Sales") },
  ]);
  for (const model of [
    "instanceTemplate",
    "project",
    "projectTask",
    "template",
  ]) {
    mock.db[model]!.findMany!.mockResolvedValue([]);
  }
});

describe("search.query", () => {
  it("only searches the caller's teams and requires every word", async () => {
    await createTestCaller(mock).search.query({ query: "srv berlin" });

    const { where } = findManyArgs("instanceTemplate");
    expect(where.teamId).toEqual({ in: [1, 2] });
    expect(where.AND).toHaveLength(2);
    expect(where.AND?.[0]?.OR).toContainEqual({
      InstanceField: { some: { value: { contains: "srv" } } },
    });
    expect(findManyArgs("projectTask").where.project).toEqual({
      teamId: { in: [1, 2] },
    });
  });

  it("only searches templates of teams the caller administers", async () => {
    await createTestCaller(mock).search.query({ query: "setup" });
    expect(findManyArgs("template").where.teamId).toEqual({ in: [2] });
  });

  it("skips templates when the caller administers no team", async () => {
    mock.db.teamMember!.findMany!.mockResolvedValue([
      { role: "MEMBER", team: team(1, "Ops") },
    ]);
    const result = await createTestCaller(mock).search.query({
      query: "setup",
    });
    expect(mock.db.template!.findMany).not.toHaveBeenCalled();
    expect(result.templates).toEqual([]);
  });

  it("finds teams by name and summarizes processes", async () => {
    mock.db.instanceTemplate!.findMany!.mockResolvedValue([
      {
        id: 5,
        teamId: 1,
        status: "OPEN",
        dueDate: null,
        team: team(1, "Ops Berlin"),
        template: { name: "Server setup" },
        InstanceField: [
          { id: 1, label: "Hostname", value: "srv-01", order: 1 },
          { id: 2, label: "Location", value: "Berlin", order: 2 },
        ],
      },
    ]);
    const result = await createTestCaller(mock).search.query({
      query: "berlin",
    });
    expect(result.teams.map((found) => found.id)).toEqual([1]);
    expect(result.processes[0]).toMatchObject({
      id: 5,
      title: "srv-01",
      templateName: "Server setup",
      match: { label: "Location", value: "Berlin" },
    });
  });

  it("returns nothing without teams", async () => {
    mock.db.teamMember!.findMany!.mockResolvedValue([]);
    const result = await createTestCaller(mock).search.query({ query: "x1" });
    expect(result).toEqual({
      processes: [],
      projects: [],
      tasks: [],
      templates: [],
      teams: [],
    });
    expect(mock.db.instanceTemplate!.findMany).not.toHaveBeenCalled();
  });

  it("rejects too short queries", async () => {
    await expect(
      createTestCaller(mock).search.query({ query: " a " }),
    ).rejects.toThrow();
  });
});
