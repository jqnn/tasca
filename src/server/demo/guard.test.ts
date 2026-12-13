import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMockDb, createTestCaller } from "~/test/router-helpers";

vi.mock("~/server/auth", () => ({ auth: vi.fn() }));
vi.mock("~/server/db", () => ({ db: {} }));

let mock: ReturnType<typeof createMockDb>;

/** Answers the next request's auth check, then the guard's lookup. */
function withTargetUser(userName: string) {
  mock.db
    .user!.findUnique!.mockResolvedValueOnce({ id: 1, role: "ADMINISTRATOR" })
    .mockResolvedValueOnce({ userName });
}

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  mock = createMockDb({
    user: ["findUnique", "update", "deleteMany"],
    team: ["deleteMany"],
    authMethod: ["create"],
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("demo mode guards", () => {
  it("protects the demo accounts from deletion and role changes", async () => {
    vi.stubEnv("DEMO", "true");
    const caller = createTestCaller(mock);

    for (const userName of ["admin", "demo"]) {
      withTargetUser(userName);
      await expect(caller.user.delete({ id: 2 })).rejects.toMatchObject({
        code: "FORBIDDEN",
        message: "demo-restricted",
      });
      withTargetUser(userName);
      await expect(
        caller.user.updateRole({ id: 2, role: "USER" }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
    expect(mock.$transaction).not.toHaveBeenCalled();
    expect(mock.db.user!.update).not.toHaveBeenCalled();
  });

  it("still allows changing other users", async () => {
    vi.stubEnv("DEMO", "true");
    withTargetUser("a.weber");

    await createTestCaller(mock).user.updateRole({ id: 3, role: "OPERATOR" });

    expect(mock.db.user!.update).toHaveBeenCalled();
  });

  it("does not restrict regular instances", async () => {
    withTargetUser("demo");

    await createTestCaller(mock).user.updateRole({ id: 2, role: "OPERATOR" });

    expect(mock.db.user!.update).toHaveBeenCalled();
  });

  it("blocks directory auth methods in demo mode", async () => {
    vi.stubEnv("DEMO", "true");

    await expect(
      createTestCaller(mock).authMethod.create({
        type: "LDAP",
        description: "evil",
        controllers: "ldap.example.com",
        baseDN: "dc=example,dc=com",
        usersDN: "",
        uidAttribute: "uid",
        accountSuffix: "",
        securityType: "NONE",
        port: 389,
        userName: "",
        password: "",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mock.db.authMethod!.create).not.toHaveBeenCalled();
  });

  it("disables profile pictures in demo mode", async () => {
    vi.stubEnv("DEMO", "true");
    mock.db.user!.findUnique!.mockResolvedValueOnce({
      id: 1,
      role: "USER",
    });

    await expect(
      createTestCaller(mock).user.updateProfileImage({ image: null }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", message: "demo-restricted" });
    expect(mock.db.user!.update).not.toHaveBeenCalled();
  });
});
