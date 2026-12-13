import { beforeEach, describe, expect, it, vi } from "vitest";
import type { db as appDb } from "~/server/db";

const listDirectoryUsers = vi.hoisted(() => vi.fn());
vi.mock("~/server/auth/directory", () => ({ listDirectoryUsers }));

import { runDirectorySync } from "~/server/directory-sync";

const LDAP = { id: 2, description: "Corp LDAP", type: "LDAP" };

function createDb(
  settings: { key: string; value: unknown }[],
  { aliceEmail = null }: { aliceEmail?: string | null } = {},
) {
  const tx = {
    user: {
      create: vi.fn(async ({ data }: { data: { userName: string } }) => ({
        id: 100,
        ...data,
      })),
    },
    team: { create: vi.fn(async () => ({ id: 200 })) },
    teamMember: { create: vi.fn(async () => ({})) },
  };
  const db = {
    setting: {
      findMany: vi.fn(async () => settings),
      upsert: vi.fn(async () => ({})),
    },
    authMethod: { findMany: vi.fn(async () => [LDAP]) },
    user: {
      findMany: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
        // lookup by user name
        if ("userName" in where) {
          return [
            {
              id: 1,
              userName: "alice",
              displayName: "Old Name",
              email: aliceEmail,
              authMethodId: LDAP.id,
            },
            {
              id: 3,
              userName: "carol",
              displayName: "Carol",
              email: null,
              authMethodId: 1, // local account with the same name
            },
          ];
        }
        // members of the auth method
        return [{ userName: "alice" }, { userName: "gone" }];
      }),
      // email lookup: only "taken@corp.test" belongs to someone else
      findFirst: vi.fn(async ({ where }: { where: { email?: string } }) =>
        where.email === "taken@corp.test" ? { id: 9 } : null,
      ),
      update: vi.fn(async () => ({})),
    },
    auditLog: { create: vi.fn(async () => ({})) },
    team: { findUnique: vi.fn() },
    $transaction: vi.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
  };
  return { db, tx };
}

beforeEach(() => {
  listDirectoryUsers.mockReset();
  listDirectoryUsers.mockResolvedValue([
    { userName: "alice", displayName: "Alice Liddell", email: null },
    { userName: "bob", displayName: "Bob", email: "bob@corp.test" },
    { userName: "carol", displayName: "Carol C.", email: null },
  ]);
});

describe("runDirectorySync", () => {
  it("updates display names but imports nobody by default", async () => {
    const { db, tx } = createDb([]);

    const result = await runDirectorySync(db as unknown as typeof appDb, {
      trigger: "manual",
    });

    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { displayName: "Alice Liddell" },
    });
    expect(tx.user.create).not.toHaveBeenCalled();
    expect(result?.methods[0]).toMatchObject({
      found: 3,
      created: 0,
      updated: 1,
      skipped: 1, // carol signs in locally
      missing: 1, // "gone"
      error: null,
    });
    expect(db.setting.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { key: "state.directorySync" } }),
    );
  });

  it("imports new users with the default role and the personal team setting", async () => {
    const { db, tx } = createDb([
      { key: "directorySyncImportUsers", value: true },
      { key: "defaultRole", value: "OPERATOR" },
      { key: "personalTeamOnCreate", value: false },
    ]);

    const result = await runDirectorySync(db as unknown as typeof appDb, {
      trigger: "schedule",
    });

    expect(tx.user.create).toHaveBeenCalledTimes(1);
    expect(tx.user.create).toHaveBeenCalledWith({
      data: {
        userName: "bob",
        displayName: "Bob",
        role: "OPERATOR",
        authMethodId: LDAP.id,
        password: null,
        email: "bob@corp.test",
      },
    });
    expect(tx.team.create).not.toHaveBeenCalled();
    expect(result?.methods[0]?.created).toBe(1);
  });

  it("copies the directory's email address", async () => {
    listDirectoryUsers.mockResolvedValue([
      { userName: "alice", displayName: "Old Name", email: "alice@corp.test" },
    ]);
    const { db } = createDb([]);

    const result = await runDirectorySync(db as unknown as typeof appDb, {
      trigger: "manual",
    });

    expect(db.user.update).toHaveBeenCalledTimes(1);
    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { email: "alice@corp.test" },
    });
    expect(result?.methods[0]?.updated).toBe(1);
  });

  it("removes the address when the directory has none", async () => {
    listDirectoryUsers.mockResolvedValue([
      { userName: "alice", displayName: "Old Name", email: null },
    ]);
    const { db } = createDb([], { aliceEmail: "old@corp.test" });

    await runDirectorySync(db as unknown as typeof appDb, {
      trigger: "manual",
    });

    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { email: null },
    });
  });

  it("keeps the old address when another user has the new one", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    listDirectoryUsers.mockResolvedValue([
      { userName: "alice", displayName: "Old Name", email: "taken@corp.test" },
    ]);
    const { db } = createDb([], { aliceEmail: "old@corp.test" });

    const result = await runDirectorySync(db as unknown as typeof appDb, {
      trigger: "manual",
    });

    expect(db.user.update).not.toHaveBeenCalled();
    expect(result?.methods[0]?.updated).toBe(0);
  });

  it("reports an unreachable directory instead of failing", async () => {
    listDirectoryUsers.mockRejectedValue(new Error("No controller reachable."));
    const { db } = createDb([]);

    const result = await runDirectorySync(db as unknown as typeof appDb, {
      trigger: "manual",
    });

    expect(result?.methods[0]?.error).toBe("No controller reachable.");
    expect(db.user.update).not.toHaveBeenCalled();
  });
});
