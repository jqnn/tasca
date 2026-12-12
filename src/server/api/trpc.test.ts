import { describe, expect, it } from "vitest";

import {
  createCallerFactory,
  createTRPCRouter,
  protectedProcedure,
} from "~/server/api/trpc";
import { createMockDb, makeSession, stubUser } from "~/test/trpc";

const testRouter = createTRPCRouter({
  whoAmI: protectedProcedure.query(({ ctx }) => ctx.session.user.id),
});
const createCaller = createCallerFactory(testRouter);

describe("protectedProcedure", () => {
  it("rejects calls without a session", async () => {
    const caller = createCaller({
      db: createMockDb(),
      session: null,
      headers: new Headers(),
    });

    await expect(caller.whoAmI()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });

  it("rejects sessions whose user no longer exists", async () => {
    const db = createMockDb();
    db.user.findUnique.mockResolvedValue(null);
    const caller = createCaller({
      db,
      session: makeSession({ id: "42" }),
      headers: new Headers(),
    });

    await expect(caller.whoAmI()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });

  it("passes the session user through to the resolver", async () => {
    const db = createMockDb();
    stubUser(db, { id: 42 });
    const caller = createCaller({
      db,
      session: makeSession({ id: "42" }),
      headers: new Headers(),
    });

    await expect(caller.whoAmI()).resolves.toBe("42");
  });
});
