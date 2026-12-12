/**
 * Helpers for calling tRPC procedures directly in tests, without HTTP,
 * next-auth or a real database.
 *
 * The database is a `mockDeep<PrismaClient>()` from `vitest-mock-extended`:
 * every model delegate and method (e.g. `db.template.findMany`) is a typed
 * `vi.fn()` that returns `undefined` until you stub it, e.g.
 * `db.template.findMany.mockResolvedValue([...])`.
 *
 * @example
 * const { caller, db } = createTestCaller({ session: makeSession() });
 * db.template.findMany.mockResolvedValue([]);
 * await caller.template.findAll({ teamId: 1 });
 * expect(db.template.findMany).toHaveBeenCalledWith({ where: { teamId: 1 } });
 */
import type { PrismaClient, Role, TeamRole } from "@prisma/client";
import type { Session } from "next-auth";
import { mockDeep, type DeepMockProxy } from "vitest-mock-extended";

import { createCaller } from "~/server/api/root";

export type MockDb = DeepMockProxy<PrismaClient>;

export function createMockDb(): MockDb {
  return mockDeep<PrismaClient>();
}

export type MakeSessionOptions = {
  id?: string;
  userName?: string;
  displayName?: string | null;
  /** Optional role; only added to `session.user` when given. */
  role?: string;
  expires?: string;
};

export function makeSession({
  id = "1",
  userName = "test.user",
  displayName = "Test User",
  role,
  expires = new Date(Date.now() + 60 * 60 * 1000).toISOString(),
}: MakeSessionOptions = {}): Session {
  const user: Session["user"] = {
    id,
    userName,
    displayName,
    name: displayName,
    email: null,
    image: null,
  };
  return {
    expires,
    // Spread so a `role` can be attached before the Session type declares it.
    user: { ...user, ...(role !== undefined ? { role } : {}) },
  };
}

export type CreateTestCallerOptions = {
  /** `null`/omitted = unauthenticated request. */
  session?: Session | null;
  /** Defaults to a fresh `createMockDb()`. */
  db?: MockDb;
  headers?: Headers;
};

export function createTestCaller({
  session = null,
  db = createMockDb(),
  headers = new Headers(),
}: CreateTestCallerOptions = {}) {
  const caller = createCaller({ db, session, headers });
  return { caller, db, session };
}

/**
 * Stubs the user lookup done by `protectedProcedure`, so the session user
 * exists in the (mocked) database with the given global role.
 */
export function stubUser(
  db: MockDb,
  { id = 1, role = "USER" }: { id?: number; role?: Role } = {},
) {
  db.user.findUnique.mockResolvedValue({ id, role } as Awaited<
    ReturnType<typeof db.user.findUnique>
  >);
}

/** Stubs the caller's team membership used by the team-scoped checks. */
export function stubTeamRole(db: MockDb, role: TeamRole | null) {
  db.teamMember.findUnique.mockResolvedValue(
    (role ? { role } : null) as Awaited<
      ReturnType<typeof db.teamMember.findUnique>
    >,
  );
}
