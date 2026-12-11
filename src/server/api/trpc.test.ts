import { describe, expect, it } from "vitest";

import {
  createCallerFactory,
  createTRPCRouter,
  protectedProcedure,
} from "~/server/api/trpc";
import { createMockDb, makeSession } from "~/test/trpc";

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

  it("passes the session user through to the resolver", async () => {
    const caller = createCaller({
      db: createMockDb(),
      session: makeSession({ id: "42" }),
      headers: new Headers(),
    });

    await expect(caller.whoAmI()).resolves.toBe("42");
  });
});
