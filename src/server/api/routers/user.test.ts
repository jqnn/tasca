import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
import { createMockDb, createTestCaller } from "~/test/router-helpers";
import { EMAIL_TAKEN_MESSAGE } from "~/lib/user-errors";

vi.mock("~/server/auth", () => ({ auth: vi.fn() }));
vi.mock("~/server/db", () => ({ db: {} }));

let mock: ReturnType<typeof createMockDb>;

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  mock = createMockDb({
    user: ["create", "findMany", "update"],
    session: ["deleteMany"],
    team: ["create"],
    teamMember: ["create"],
    setting: ["findMany"],
    authMethod: ["findUnique"],
  });
  mock.db.setting!.findMany!.mockResolvedValue([]);
  mock.db.authMethod!.findUnique!.mockResolvedValue({ type: "LOCAL" });
});

function uniqueViolation(target?: string) {
  return new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
    code: "P2002",
    clientVersion: "test",
    meta: target ? { target } : undefined,
  });
}

/** Answers the user lookup of the procedure; the role check keeps working. */
function mockTargetUser(user: {
  email: string | null;
  authMethod: { type: string };
}) {
  // returned synchronously; the router awaits it either way
  mock.db.user!.findUnique!.mockImplementation(
    (args: { select?: Record<string, unknown> }) =>
      args.select && "email" in args.select
        ? { userName: "jdoe", ...user }
        : { id: 1, role: "ADMINISTRATOR" },
  );
}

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
    mock.tx.user!.create!.mockRejectedValue(uniqueViolation());

    await expect(
      createTestCaller(mock).user.create(input),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("stores a local user's email address in lower case", async () => {
    mock.tx.user!.create!.mockResolvedValue({ id: 4 });
    mock.tx.team!.create!.mockResolvedValue({ id: 8 });

    await createTestCaller(mock).user.create({
      ...input,
      email: " John.Doe@Example.com ",
    });

    expect(mock.tx.user!.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        email: "john.doe@example.com",
      }) as never,
    });
  });

  it("ignores the email address of a directory user", async () => {
    mock.db.authMethod!.findUnique!.mockResolvedValue({ type: "AD" });
    mock.tx.user!.create!.mockResolvedValue({ id: 4 });
    mock.tx.team!.create!.mockResolvedValue({ id: 8 });

    await createTestCaller(mock).user.create({
      ...input,
      password: null,
      email: "jdoe@example.com",
    });

    expect(mock.tx.user!.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ email: null }) as never,
    });
  });

  it("reports an email address that is already taken", async () => {
    mock.tx.user!.create!.mockRejectedValue(uniqueViolation("User_email_key"));

    await expect(
      createTestCaller(mock).user.create({ ...input, email: "a@example.com" }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: EMAIL_TAKEN_MESSAGE,
    });
  });
});

describe("user.updateEmail", () => {
  it("sets a local user's email address", async () => {
    mockTargetUser({ email: null, authMethod: { type: "LOCAL" } });

    await createTestCaller(mock).user.updateEmail({
      id: 4,
      email: "JDoe@Example.com",
    });

    expect(mock.db.user!.update).toHaveBeenCalledWith({
      where: { id: 4 },
      data: { email: "jdoe@example.com" },
    });
  });

  it("removes it with null", async () => {
    mockTargetUser({ email: "old@example.com", authMethod: { type: "LOCAL" } });

    await createTestCaller(mock).user.updateEmail({ id: 4, email: null });

    expect(mock.db.user!.update).toHaveBeenCalledWith({
      where: { id: 4 },
      data: { email: null },
    });
  });

  it("leaves directory users to LDAP/AD", async () => {
    mockTargetUser({ email: null, authMethod: { type: "LDAP" } });

    await expect(
      createTestCaller(mock).user.updateEmail({ id: 4, email: "a@b.de" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mock.db.user!.update).not.toHaveBeenCalled();
  });

  it("reports an email address that is already taken", async () => {
    mockTargetUser({ email: null, authMethod: { type: "LOCAL" } });
    mock.db.user!.update!.mockRejectedValue(uniqueViolation("User_email_key"));

    await expect(
      createTestCaller(mock).user.updateEmail({ id: 4, email: "a@b.de" }),
    ).rejects.toMatchObject({ message: EMAIL_TAKEN_MESSAGE });
  });

  it("rejects an invalid address", async () => {
    await expect(
      createTestCaller(mock).user.updateEmail({ id: 4, email: "not-an-email" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

describe("user.updateProfileImage", () => {
  const png = `data:image/png;base64,${Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
  ]).toString("base64")}`;

  it("stores the caller's picture", async () => {
    await createTestCaller(mock).user.updateProfileImage({ image: png });

    expect(mock.db.user!.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { image: png },
    });
  });

  it("removes it with null", async () => {
    await createTestCaller(mock).user.updateProfileImage({ image: null });

    expect(mock.db.user!.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { image: null },
    });
  });

  it("rejects content that is not the declared image type", async () => {
    const fake = `data:image/png;base64,${Buffer.from("<svg onload=alert(1)>").toString("base64")}`;

    await expect(
      createTestCaller(mock).user.updateProfileImage({ image: fake }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      createTestCaller(mock).user.updateProfileImage({
        image: "data:image/svg+xml;base64,PHN2Zz4=",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mock.db.user!.update).not.toHaveBeenCalled();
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
    // deactivated users cannot be invited
    expect(mock.db.user!.findMany!.mock.calls[0]?.[0]).toMatchObject({
      where: { active: true },
    });
    await expect(
      createTestCaller(mock).user.search({ query: "jo", take: 21 }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

describe("user.setActive", () => {
  /** Answers the procedure's lookup of the target user. */
  function mockTarget(active: boolean) {
    mock.db.user!.findUnique!.mockImplementation(
      (args: { select?: Record<string, unknown> }) =>
        args.select && "active" in args.select
          ? { userName: "jdoe", active }
          : { id: 1, role: "ADMINISTRATOR" },
    );
  }

  it("deactivates a user and ends their sessions", async () => {
    mockTarget(true);

    await expect(
      createTestCaller(mock).user.setActive({ id: 4, active: false }),
    ).resolves.toEqual({ active: false });

    expect(mock.$transaction).toHaveBeenCalledTimes(1);
    expect(mock.tx.user!.update).toHaveBeenCalledWith({
      where: { id: 4 },
      data: { active: false },
    });
    expect(mock.tx.session!.deleteMany).toHaveBeenCalledWith({
      where: { userId: 4 },
    });
  });

  it("reactivates a user without touching sessions", async () => {
    mockTarget(false);

    await createTestCaller(mock).user.setActive({ id: 4, active: true });

    expect(mock.tx.user!.update).toHaveBeenCalledWith({
      where: { id: 4 },
      data: { active: true },
    });
    expect(mock.tx.session!.deleteMany).not.toHaveBeenCalled();
  });

  it("does nothing when the state does not change", async () => {
    mockTarget(false);

    await createTestCaller(mock).user.setActive({ id: 4, active: false });

    expect(mock.$transaction).not.toHaveBeenCalled();
  });

  it("does not let admins deactivate themselves", async () => {
    mockTarget(true);

    await expect(
      createTestCaller(mock).user.setActive({ id: 1, active: false }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mock.$transaction).not.toHaveBeenCalled();
  });

  it("reports unknown users", async () => {
    mock.db.user!.findUnique!.mockImplementation(
      (args: { select?: Record<string, unknown> }) =>
        args.select && "active" in args.select
          ? null
          : { id: 1, role: "ADMINISTRATOR" },
    );

    await expect(
      createTestCaller(mock).user.setActive({ id: 4, active: false }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
