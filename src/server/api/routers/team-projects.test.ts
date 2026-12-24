import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createMockDb,
  createTestCaller,
  TEST_TEAM_ID,
} from "~/test/router-helpers";
import {
  defaultProjectStatuses,
  hasRequiredStatuses,
  replacementStatus,
} from "~/lib/project-status";

vi.mock("~/server/auth", () => ({ auth: vi.fn() }));
vi.mock("~/server/db", () => ({ db: {} }));

const models = {
  project: ["findUnique", "create"],
  projectTask: [
    "findUnique",
    "create",
    "createMany",
    "update",
    "updateMany",
    "delete",
  ],
  template: ["findUnique"],
  templateTask: ["findMany"],
  projectStatus: ["findUnique", "create", "update", "delete"],
  timeEntry: [
    "findUnique",
    "findMany",
    "create",
    "update",
    "delete",
    "groupBy",
  ],
  auditLog: ["create"],
  team: ["findUnique"],
  user: ["findUnique"],
};

const OPEN = { id: 1, name: "Open", color: "gray", order: 0, done: false };
const DOING = { id: 2, name: "Doing", color: "blue", order: 1, done: false };
const DONE = { id: 3, name: "Done", color: "green", order: 2, done: true };

let mock: ReturnType<typeof createMockDb>;

/** The project every lookup returns, on the root client and in transactions. */
function withProject(
  statuses = [DOING, OPEN, DONE],
  status: "OPEN" | "COMPLETED" = "OPEN",
) {
  const project = { id: 5, teamId: 7, status, ProjectStatus: statuses };
  mock.db.project!.findUnique!.mockResolvedValue(project);
  mock.tx.project!.findUnique!.mockResolvedValue(project);
}

beforeEach(() => {
  mock = createMockDb(models);
  // resource lookups: task 9 and every status belong to project 5 of team 7
  mock.db.projectTask!.findUnique!.mockResolvedValue({
    id: 9,
    projectId: 5,
    project: { teamId: 7 },
  });
  mock.db.projectStatus!.findUnique!.mockResolvedValue({
    project: { teamId: 7 },
  });
  mock.tx.projectStatus!.findUnique!.mockResolvedValue({ projectId: 5 });
  mock.db.projectTask!.create!.mockResolvedValue({ id: 9, editorId: null });
  mock.db.projectTask!.update!.mockResolvedValue({ id: 9, editorId: null });
  withProject();
});

describe("project status rules", () => {
  it("needs at least one open and one done status", () => {
    expect(hasRequiredStatuses([OPEN, DONE])).toBe(true);
    expect(hasRequiredStatuses([OPEN, DOING])).toBe(false);
    expect(hasRequiredStatuses([DONE])).toBe(false);
  });

  it("moves tasks of a deleted status to the first status of the same kind", () => {
    expect(replacementStatus([OPEN, DOING, DONE], DOING)).toBe(OPEN);
    expect(replacementStatus([DOING, OPEN, DONE], OPEN)).toBe(DOING);
    const archived = { ...DONE, id: 4, order: 3 };
    expect(replacementStatus([OPEN, DONE, archived], DONE)).toBe(archived);
  });

  it("names the default statuses in the request language", () => {
    expect(defaultProjectStatuses("de-DE").map((s) => s.name)).toEqual([
      "Offen",
      "In Bearbeitung",
      "Erledigt",
    ]);
    expect(defaultProjectStatuses("en-US").map((s) => s.done)).toEqual([
      false,
      false,
      true,
    ]);
  });
});

describe("teamProjects tasks", () => {
  it("creates a task in the first open status by default", async () => {
    await createTestCaller(mock).teamProjects.createTask({
      projectId: 5,
      task: "Rotate keys",
      description: "Line 1\nLine 2\n\n",
      dueDate: "2027-01-31",
    });

    expect(mock.db.projectTask!.create!.mock.calls[0]?.[0]).toMatchObject({
      data: {
        statusId: OPEN.id,
        status: "OPEN",
        description: "Line 1\nLine 2",
        dueDate: new Date("2027-01-31T00:00:00Z"),
        editorId: null,
      },
    });
  });

  it("rejects impossible due dates", async () => {
    await expect(
      createTestCaller(mock).teamProjects.createTask({
        projectId: 5,
        task: "x",
        dueDate: "2027-02-30",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("completes the task when it moves to a done status", async () => {
    await createTestCaller(mock).teamProjects.updateTask({
      id: 9,
      statusId: DONE.id,
      dueDate: null,
    });

    expect(mock.db.projectTask!.update).toHaveBeenCalledWith({
      where: { id: 9 },
      data: { statusId: DONE.id, status: "COMPLETED", dueDate: null },
    });
  });

  it("ticks a task off into the first done status and reopens into the first open one", async () => {
    const caller = createTestCaller(mock);
    await caller.teamProjects.updateState({ id: 9, value: true });
    await caller.teamProjects.updateState({ id: 9, value: false });

    expect(mock.db.projectTask!.update).toHaveBeenNthCalledWith(1, {
      where: { id: 9 },
      data: { status: "COMPLETED", statusId: DONE.id },
    });
    expect(mock.db.projectTask!.update).toHaveBeenNthCalledWith(2, {
      where: { id: 9 },
      data: { status: "OPEN", statusId: OPEN.id },
    });
  });

  it("does not change tasks of a completed project", async () => {
    withProject(undefined, "COMPLETED");

    await expect(
      createTestCaller(mock).teamProjects.updateTask({ id: 9, task: "x" }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    await expect(
      createTestCaller(mock).teamProjects.deleteTask({ id: 9 }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(mock.db.projectTask!.update).not.toHaveBeenCalled();
    expect(mock.db.projectTask!.delete).not.toHaveBeenCalled();
  });
});

describe("teamProjects statuses", () => {
  it("creates new projects with the default statuses", async () => {
    mock.tx.project!.create!.mockResolvedValue({
      id: 5,
      name: "p",
      teamId: 7,
      ProjectStatus: [OPEN, DOING, DONE],
    });

    const project = await createTestCaller(mock).teamProjects.create({
      teamId: 7,
      name: "p",
    });

    expect(mock.tx.project!.create!.mock.calls[0]?.[0]).toMatchObject({
      data: { ProjectStatus: { create: defaultProjectStatuses("en-US") } },
    });
    expect(project).toEqual({ id: 5, name: "p", teamId: 7 });
    expect(mock.tx.projectTask!.createMany).not.toHaveBeenCalled();
  });

  it("turns the steps of a template into open tasks", async () => {
    mock.tx.project!.create!.mockResolvedValue({
      id: 5,
      name: "p",
      teamId: 7,
      ProjectStatus: [DOING, OPEN, DONE],
    });
    mock.tx.templateTask!.findMany!.mockResolvedValue([
      { task: "Order boxes", description: "60 boxes\n" },
      { task: "Book movers", description: "" },
    ]);

    await createTestCaller(mock).teamProjects.create({
      teamId: 7,
      name: "p",
      templateId: 11,
    });

    expect(mock.tx.templateTask!.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { templateId: 11 } }),
    );
    expect(mock.tx.projectTask!.createMany).toHaveBeenCalledWith({
      data: [
        {
          projectId: 5,
          task: "Order boxes",
          description: "60 boxes",
          statusId: OPEN.id,
          status: "OPEN",
        },
        {
          projectId: 5,
          task: "Book movers",
          description: null,
          statusId: OPEN.id,
          status: "OPEN",
        },
      ],
    });
  });

  it("rejects a template of another team", async () => {
    mock.db.template!.findUnique!.mockResolvedValue({ teamId: 8 });

    await expect(
      createTestCaller(mock).teamProjects.create({
        teamId: 7,
        name: "p",
        templateId: 11,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mock.tx.project!.create).not.toHaveBeenCalled();
  });

  it("rejects a deactivated template", async () => {
    mock.db.template!.findUnique!.mockResolvedValue({
      teamId: 7,
      active: false,
    });

    await expect(
      createTestCaller(mock).teamProjects.create({
        teamId: 7,
        name: "p",
        templateId: 11,
      }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(mock.tx.project!.create).not.toHaveBeenCalled();
  });

  it("appends new statuses at the end", async () => {
    await createTestCaller(mock).teamProjects.createStatus({
      projectId: 5,
      name: "Review",
      color: "violet",
      done: false,
    });

    expect(mock.db.projectStatus!.create!.mock.calls[0]?.[0]).toMatchObject({
      data: { name: "Review", order: 3 },
    });
  });

  it("moves the tasks of a deleted status, in one transaction", async () => {
    const result = await createTestCaller(mock).teamProjects.deleteStatus({
      id: DOING.id,
    });

    expect(result).toEqual({ replacementId: OPEN.id });
    expect(mock.tx.projectTask!.updateMany).toHaveBeenCalledWith({
      where: { statusId: DOING.id },
      data: { statusId: OPEN.id, status: "OPEN" },
    });
    expect(mock.tx.projectStatus!.delete).toHaveBeenCalledWith({
      where: { id: DOING.id },
    });
  });

  it("keeps the last done status", async () => {
    await expect(
      createTestCaller(mock).teamProjects.deleteStatus({ id: DONE.id }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(mock.tx.projectStatus!.delete).not.toHaveBeenCalled();
  });

  it("re-evaluates the tasks when a status becomes done", async () => {
    await createTestCaller(mock).teamProjects.updateStatus({
      id: DOING.id,
      done: true,
    });

    expect(mock.tx.projectTask!.updateMany).toHaveBeenCalledWith({
      where: { statusId: DOING.id },
      data: { status: "COMPLETED" },
    });
  });

  it("refuses to make the last open status done", async () => {
    withProject([OPEN, DONE]);

    await expect(
      createTestCaller(mock).teamProjects.updateStatus({
        id: OPEN.id,
        done: true,
      }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(mock.tx.projectTask!.updateMany).not.toHaveBeenCalled();
  });

  it("only reorders the project's own statuses", async () => {
    await expect(
      createTestCaller(mock).teamProjects.reorderStatuses({
        projectId: 5,
        items: [{ id: 99, order: 0 }],
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

describe("teamProjects time entries", () => {
  /** Entry 20 on task 9 (project 5, team 7), booked by `userId`. */
  function withEntry(userId: number | null) {
    mock.db.timeEntry!.findUnique!.mockResolvedValue({
      id: 20,
      userId,
      task: { projectId: 5, project: { teamId: 7 } },
    });
  }

  function asMember() {
    mock.db.teamMember!.findUnique!.mockResolvedValue({ role: "MEMBER" });
  }

  it("books time for the caller", async () => {
    await createTestCaller(mock).teamProjects.createTimeEntry({
      taskId: 9,
      minutes: 90,
      date: "2026-12-13",
      note: "  Kickoff  ",
    });

    expect(mock.db.timeEntry!.create!.mock.calls[0]?.[0]).toMatchObject({
      data: {
        taskId: 9,
        userId: 1,
        minutes: 90,
        date: new Date("2026-12-13T00:00:00Z"),
        note: "Kickoff",
      },
    });
  });

  it("stores a blank note as none", async () => {
    await createTestCaller(mock).teamProjects.createTimeEntry({
      taskId: 9,
      minutes: 5,
      date: "2026-12-13",
      note: "   ",
    });

    expect(mock.db.timeEntry!.create!.mock.calls[0]?.[0]).toMatchObject({
      data: { note: null },
    });
  });

  it("rejects durations outside one minute to one day", async () => {
    for (const minutes of [0, 1441, 1.5]) {
      await expect(
        createTestCaller(mock).teamProjects.createTimeEntry({
          taskId: 9,
          minutes,
          date: "2026-12-13",
        }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    }
    expect(mock.db.timeEntry!.create).not.toHaveBeenCalled();
  });

  it("does not book time on a completed project", async () => {
    withProject(undefined, "COMPLETED");

    await expect(
      createTestCaller(mock).teamProjects.createTimeEntry({
        taskId: 9,
        minutes: 30,
        date: "2026-12-13",
      }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(mock.db.timeEntry!.create).not.toHaveBeenCalled();
  });

  it("lets the author change their entry", async () => {
    asMember();
    withEntry(1);

    await createTestCaller(mock).teamProjects.updateTimeEntry({
      id: 20,
      minutes: 45,
      note: null,
    });

    expect(mock.db.timeEntry!.update!.mock.calls[0]?.[0]).toMatchObject({
      where: { id: 20 },
      data: { minutes: 45, note: null },
    });
  });

  it("keeps members away from other people's entries", async () => {
    asMember();
    withEntry(2);

    await expect(
      createTestCaller(mock).teamProjects.updateTimeEntry({
        id: 20,
        minutes: 45,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      createTestCaller(mock).teamProjects.deleteTimeEntry({ id: 20 }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mock.db.timeEntry!.update).not.toHaveBeenCalled();
    expect(mock.db.timeEntry!.delete).not.toHaveBeenCalled();
  });

  it("lets team administrators delete any entry", async () => {
    withEntry(2);

    await createTestCaller(mock).teamProjects.deleteTimeEntry({ id: 20 });

    expect(mock.db.timeEntry!.delete).toHaveBeenCalledWith({
      where: { id: 20 },
    });
  });

  it("does not change entries of a completed project", async () => {
    withEntry(1);
    withProject(undefined, "COMPLETED");

    await expect(
      createTestCaller(mock).teamProjects.deleteTimeEntry({ id: 20 }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(mock.db.timeEntry!.delete).not.toHaveBeenCalled();
  });

  it("marks which entries the caller may change", async () => {
    asMember();
    mock.db.projectTask!.findUnique!.mockResolvedValue({
      project: { teamId: 7, status: "OPEN" },
    });
    mock.db.timeEntry!.findMany!.mockResolvedValue([
      { id: 21, userId: 1, minutes: 30 },
      { id: 22, userId: 2, minutes: 60 },
    ]);

    const entries = await createTestCaller(mock).teamProjects.findTimeEntries({
      id: 9,
    });

    expect(entries.map((entry) => [entry.id, entry.editable])).toEqual([
      [21, true],
      [22, false],
    ]);
  });

  it("adds the tracked time to every task of a project", async () => {
    mock.db.project!.findUnique!.mockResolvedValue({
      id: 5,
      teamId: 7,
      ProjectStatus: [],
      ProjectTask: [{ id: 9 }, { id: 10 }],
    });
    mock.db.timeEntry!.groupBy!.mockResolvedValue([
      { taskId: 9, _sum: { minutes: 135 } },
    ]);

    const project = await createTestCaller(mock).teamProjects.find({ id: 5 });

    expect(project?.ProjectTask).toEqual([
      { id: 9, trackedMinutes: 135 },
      { id: 10, trackedMinutes: 0 },
    ]);
  });
});

describe("teamProjects.findAll", () => {
  it("lets the database count each project's tasks", async () => {
    mock.db.project!.findMany = vi
      .fn()
      .mockResolvedValue([{ id: 12 }, { id: 13 }]);
    mock.db.projectTask!.groupBy = vi.fn().mockResolvedValue([
      { projectId: 12, status: "OPEN", _count: { _all: 3 } },
      { projectId: 12, status: "COMPLETED", _count: { _all: 2 } },
    ]);
    expect(
      await createTestCaller(mock).teamProjects.findAll({
        teamId: TEST_TEAM_ID,
        completed: false,
      }),
    ).toEqual([
      { id: 12, taskCounts: { total: 5, completed: 2 } },
      { id: 13, taskCounts: { total: 0, completed: 0 } },
    ]);
    expect(mock.db.projectTask!.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { project: { teamId: TEST_TEAM_ID, status: "OPEN" } },
      }),
    );
  });
});
