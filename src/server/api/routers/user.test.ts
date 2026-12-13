import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
import { createMockDb, createTestCaller } from "~/test/router-helpers";

vi.mock("~/server/auth", () => ({ auth: vi.fn() }));
vi.mock("~/server/db", () => ({ db: {} }));

let mock: ReturnType<typeof createMockDb>;

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  mock = createMockDb({
    user: ["create", "findMany"],
    team: ["create"],
    teamMember: ["create"],
    setting: ["findMany"],
  });
  mock.db.setting!.findMany!.mockResolvedValue([]);
});

const input = {
  userName: "jdoe",
  displayName: "John Doe",
  role: "USER" as const,
  authMethod: 1,
  password: "correct horse",
};

describe("user.create", () => {
  it("creates user, personal team and membership in one transaction", async () => {
    mock.tx.user!.create!.mockResolvedValue({ id: 4 });
    mock.tx.team!.create!.mockResolvedValue({ id: 8 });

    await createTestCaller(mock).user.create(input);

    expect(mock.$transaction).toHaveBeenCalledTimes(1);
    expect(mock.tx.teamMember!.create).toHaveBeenCalledWith({
      data: { userId: 4, teamId: 8, role: "OWNER" },
    });
  });

  it("skips the personal team when the setting is off", async () => {
    mock.db.setting!.findMany!.mockResolvedValue([
      { key: "personalTeamOnCreate", value: false },
    ]);
    mock.tx.user!.create!.mockResolvedValue({ id: 4 });

    await createTestCaller(mock).user.create(input);

    expect(mock.tx.user!.create).toHaveBeenCalledTimes(1);
    expect(mock.tx.team!.create).not.toHaveBeenCalled();
    expect(mock.tx.teamMember!.create).not.toHaveBeenCalled();
  });

  it("maps a unique violation to CONFLICT", async () => {
    mock.tx.user!.create!.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "test",
      }),
    );

    await expect(
      createTestCaller(mock).user.create(input),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("user.search", () => {
  it("caps results and never selects secrets", async () => {
    mock.db.user!.findMany!.mockResolvedValue([]);

    await createTestCaller(mock).user.search({ query: "jo" });

    expect(mock.db.user!.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        select: { id: true, userName: true, displayName: true },
        take: 10,
      }),
    );
    await expect(
      createTestCaller(mock).user.search({ query: "jo", take: 21 }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
