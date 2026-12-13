import { describe, expect, it } from "vitest";

import {
  createCallerFactory,
  createTRPCRouter,
  protectedProcedure,
} from "~/server/api/trpc";
import { createMockDb, makeSession, stubUser } from "~/test/trpc";
import { RATE_LIMITED_MESSAGE } from "~/lib/rate-limit";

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

describe("rate limit", () => {
  it("rejects every procedure of a request over the website limit", async () => {
    const db = createMockDb();
    stubUser(db, { id: 42 });
    const caller = createCaller({
      db,
      session: makeSession({ id: "42" }),
      headers: new Headers(),
      rateLimit: {
        allowed: false,
        limit: 60,
        remaining: 0,
        retryAfter: 1,
        reset: 60,
      },
    });

    await expect(caller.whoAmI()).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
      message: RATE_LIMITED_MESSAGE,
    });
    expect(db.user.findUnique.mock.calls).toHaveLength(0);
  });
});
