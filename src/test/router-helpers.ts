import { vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import type { Session } from "~/server/auth/session";
import { createCaller } from "~/server/api/root";

type MockFn = ReturnType<typeof vi.fn>;
export type MockModel = Record<string, MockFn>;
export type MockDb = Record<string, MockModel>;

/** Team every resource belongs to by default (see `createMockDb`). */
export const TEST_TEAM_ID = 7;

/**
 * Builds a fake Prisma client. `tx` is the client handed to interactive
 * transactions; `db` is the root client. They are distinct objects so tests
 * can assert that writes go through the transaction.
 *
 * The root client is pre-wired for the authorization checks that run before
 * the business logic: the caller (user 1) is a global ADMINISTRATOR, OWNER of
 * every team, and every `findUnique` on the root client resolves to a record
 * of team `teamId`. Override single mocks to test other cases.
 */
export function createMockDb(
  models: Record<string, string[]>,
  { teamId = TEST_TEAM_ID }: { teamId?: number } = {},
) {
  const build = (): MockDb =>
    Object.fromEntries(
      Object.entries(models).map(([model, methods]) => [
        model,
        Object.fromEntries(methods.map((method) => [method, vi.fn()])),
      ]),
    );

  const tx = build();
  const db = build();

  const owned = { teamId };
  for (const model of Object.values(db)) {
    model.findUnique?.mockResolvedValue({
      teamId,
      // templates: active, so processes can be started from them
      active: true,
      instance: owned,
      template: owned,
      project: owned,
    });
  }
  db.user = {
    ...db.user,
    findUnique: vi.fn().mockResolvedValue({ id: 1, role: "ADMINISTRATOR" }),
  };
  db.teamMember = {
    ...db.teamMember,
    findUnique: vi.fn().mockResolvedValue({ role: "OWNER" }),
  };
  const $transaction = vi.fn(async (arg: unknown) => {
    if (typeof arg === "function") {
      return (arg as (client: MockDb) => Promise<unknown>)(tx);
    }
    return Promise.all(arg as Promise<unknown>[]);
  });

  return { db, tx, $transaction };
}

export function createTestCaller(mock: ReturnType<typeof createMockDb>) {
  const session = {
    user: {
      id: "1",
      userName: "tester",
      displayName: null,
      email: null,
      image: null,
    },
    expires: new Date(Date.now() + 60_000).toISOString(),
  } as Session;

  return createCaller({
    db: {
      ...mock.db,
      $transaction: mock.$transaction,
    } as unknown as PrismaClient,
    session,
    headers: new Headers(),
  });
}
