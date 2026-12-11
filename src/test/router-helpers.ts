import { vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import type { Session } from "next-auth";
import { createCaller } from "~/server/api/root";

type MockFn = ReturnType<typeof vi.fn>;
export type MockModel = Record<string, MockFn>;
export type MockDb = Record<string, MockModel>;

/**
 * Builds a fake Prisma client. `tx` is the client handed to interactive
 * transactions; `db` is the root client. They are distinct objects so tests
 * can assert that writes go through the transaction.
 */
export function createMockDb(models: Record<string, string[]>) {
  const build = (): MockDb =>
    Object.fromEntries(
      Object.entries(models).map(([model, methods]) => [
        model,
        Object.fromEntries(methods.map((method) => [method, vi.fn()])),
      ]),
    );

  const tx = build();
  const db = build();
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
    user: { id: "1", name: "tester" },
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
