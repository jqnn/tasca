import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMockDb, createTestCaller } from "~/test/router-helpers";
import { withOwner } from "~/server/team-ownership";

vi.mock("~/server/auth", () => ({ auth: vi.fn() }));
vi.mock("~/server/db", () => ({ db: {} }));

// the caller (user 1) owns team 7
const input = { teamId: 7, userId: 4 };
const member = (userId: number, role: string, active = true) => ({
  userId,
  role,
  user: { userName: `user${userId}`, active },
});

let mock: ReturnType<typeof createMockDb>;

function mockTeam(members: ReturnType<typeof member>[], personal = false) {
  mock.tx.team!.findUnique!.mockResolvedValue({
    personal,
    TeamMember: members,
  });
}

beforeEach(() => {
  mock = createMockDb({
    team: ["findUnique"],
    teamMember: ["updateMany"],
    auditLog: ["create"],
  });
  mock.tx.teamMember!.updateMany!.mockResolvedValue({ count: 1 });
  mockTeam([member(1, "OWNER"), member(4, "MEMBER")]);
});

describe("teamMember.transferOwnership", () => {
  it("makes the member the owner and keeps the old one as administrator", async () => {
    await createTestCaller(mock).teamMember.transferOwnership(input);

    expect(mock.tx.teamMember!.updateMany!.mock.calls).toEqual([
      [
        {
          // only while the caller still owns the team
          where: { teamId: 7, role: "OWNER", userId: 1 },
          data: { role: "ADMINISTRATOR" },
        },
      ],
      [{ where: { teamId: 7, userId: 4 }, data: { role: "OWNER" } }],
    ]);
    expect(mock.db.auditLog!.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: "TEAM_OWNER_CHANGED",
        details: { from: "user1", to: "user4" },
      }) as unknown,
    });
  });

  it.each([
    ["someone outside the team", [member(1, "OWNER")]],
    ["a deactivated member", [member(1, "OWNER"), member(4, "MEMBER", false)]],
    ["the owner themselves", [member(4, "OWNER")]],
  ])("does not hand the team to %s", async (_, members) => {
    mockTeam(members);
    await expect(
      createTestCaller(mock).teamMember.transferOwnership(input),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mock.tx.teamMember!.updateMany).not.toHaveBeenCalled();
  });

  it("does not hand over a personal area", async () => {
    mockTeam([member(1, "OWNER"), member(4, "MEMBER")], true);
    await expect(
      createTestCaller(mock).teamMember.transferOwnership(input),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(mock.tx.teamMember!.updateMany).not.toHaveBeenCalled();
  });

  it("changes nothing when the team got another owner meanwhile", async () => {
    mock.tx.teamMember!.updateMany!.mockResolvedValue({ count: 0 });
    await expect(
      createTestCaller(mock).teamMember.transferOwnership(input),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(mock.tx.teamMember!.updateMany).toHaveBeenCalledTimes(1);
    expect(mock.db.auditLog!.create).not.toHaveBeenCalled();
  });
});

describe("admin.setTeamOwner", () => {
  it("replaces an owner who is gone", async () => {
    mockTeam([member(2, "OWNER", false), member(4, "MEMBER")]);

    await createTestCaller(mock).admin.setTeamOwner(input);

    expect(mock.tx.teamMember!.updateMany!.mock.calls[0]).toEqual([
      {
        where: { teamId: 7, role: "OWNER" },
        data: { role: "ADMINISTRATOR" },
      },
    ]);
  });

  it("gives a team without any owner a new one", async () => {
    mockTeam([member(4, "MEMBER")]);
    mock.tx
      .teamMember!.updateMany!.mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 1 });

    await createTestCaller(mock).admin.setTeamOwner(input);

    expect(mock.tx.teamMember!.updateMany).toHaveBeenLastCalledWith({
      where: { teamId: 7, userId: 4 },
      data: { role: "OWNER" },
    });
  });
});

describe("withOwner", () => {
  it("replaces the loaded membership by the owner", () => {
    const owner = { id: 1, userName: "jan" };
    expect(withOwner({ id: 7, TeamMember: [{ user: owner }] })).toEqual({
      id: 7,
      owner,
    });
    expect(withOwner({ id: 7, TeamMember: [] })).toEqual({
      id: 7,
      owner: null,
    });
  });
});
