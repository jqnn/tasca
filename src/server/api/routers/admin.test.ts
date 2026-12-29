import { describe, expect, it } from "vitest";

import { createTestCaller, makeSession, stubUser } from "~/test/trpc";

describe("admin.auditLog", () => {
  it("pages through all entries without skipping one", async () => {
    const { caller, db } = createTestCaller({ session: makeSession() });
    stubUser(db, { role: "ADMINISTRATOR" });
    // newest first, as ordered by `id: "desc"`
    const rows = [7, 6, 5, 4, 3, 2, 1].map((id) => ({ id }));
    // what Prisma returns for `cursor`/`skip`/`take`
    db.auditLog.findMany.mockImplementation(((args: {
      take: number;
      skip?: number;
      cursor?: { id: number };
    }) => {
      const start = args.cursor
        ? rows.findIndex((row) => row.id === args.cursor!.id)
        : 0;
      const from = start + (args.skip ?? 0);
      return Promise.resolve(rows.slice(from, from + args.take));
    }) as never);

    const seen: number[] = [];
    let cursor: number | null = null;
    do {
      const page: Awaited<ReturnType<typeof caller.admin.auditLog>> =
        await caller.admin.auditLog({ limit: 3, cursor });
      seen.push(...page.entries.map((entry) => entry.id));
      cursor = page.nextCursor;
    } while (cursor !== null);

    expect(seen).toEqual([7, 6, 5, 4, 3, 2, 1]);
  });
});
