import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMockDb, createTestCaller } from "~/test/router-helpers";

vi.mock("~/server/auth", () => ({ auth: vi.fn() }));
vi.mock("~/server/db", () => ({ db: {} }));
vi.mock("~/server/notifications", () => ({ notifyTaskComment: vi.fn() }));

const models = {
  projectTask: ["findUnique"],
  taskComment: ["findUnique", "findMany", "create", "update", "delete"],
};

let mock: ReturnType<typeof createMockDb>;

function comment(userId: number, status: "OPEN" | "COMPLETED" = "OPEN") {
  return {
    userId,
    task: { project: { status, teamId: 7 } },
  };
}

beforeEach(() => {
  mock = createMockDb(models);
  mock.db.projectTask!.findUnique!.mockResolvedValue({
    project: { teamId: 7, status: "OPEN" },
  });
  mock.db.taskComment!.create!.mockResolvedValue({ id: 3 });
});

/** The caller (user 1) is a plain member of the team. */
function asMember() {
  mock.db.teamMember!.findUnique!.mockResolvedValue({ role: "MEMBER" });
}

describe("taskComment", () => {
  it("lets members comment on tasks of open projects", async () => {
    asMember();
    await createTestCaller(mock).taskComment.create({
      taskId: 9,
      body: "  Boxes are ordered.  ",
    });
    expect(mock.db.taskComment!.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { taskId: 9, userId: 1, body: "Boxes are ordered." },
      }),
    );
  });

  it("rejects comments on completed projects", async () => {
    mock.db.projectTask!.findUnique!.mockResolvedValue({
      project: { teamId: 7, status: "COMPLETED" },
    });
    await expect(
      createTestCaller(mock).taskComment.create({ taskId: 9, body: "x" }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });

  it("only lets the author edit a comment", async () => {
    mock.db.taskComment!.findUnique!.mockResolvedValue(comment(2));
    await expect(
      createTestCaller(mock).taskComment.update({ id: 3, body: "changed" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mock.db.taskComment!.update).not.toHaveBeenCalled();
  });

  it("lets team administrators delete other people's comments", async () => {
    mock.db.taskComment!.findUnique!.mockResolvedValue(comment(2));
    await createTestCaller(mock).taskComment.delete({ id: 3 });
    expect(mock.db.taskComment!.delete).toHaveBeenCalledWith({
      where: { id: 3 },
    });
  });

  it("does not let members delete other people's comments", async () => {
    asMember();
    mock.db.taskComment!.findUnique!.mockResolvedValue(comment(2));
    await expect(
      createTestCaller(mock).taskComment.delete({ id: 3 }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mock.db.taskComment!.delete).not.toHaveBeenCalled();
  });

  it("tells the client which comments it may change", async () => {
    asMember();
    mock.db.taskComment!.findMany!.mockResolvedValue([
      { id: 1, userId: 1 },
      { id: 2, userId: 2 },
    ]);
    const comments = await createTestCaller(mock).taskComment.findAll({
      id: 9,
    });
    expect(
      comments.map(({ id, canEdit, canDelete }) => ({
        id,
        canEdit,
        canDelete,
      })),
    ).toEqual([
      { id: 1, canEdit: true, canDelete: true },
      { id: 2, canEdit: false, canDelete: false },
    ]);
  });
});
