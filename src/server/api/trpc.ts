/**
 * YOU PROBABLY DON'T NEED TO EDIT THIS FILE, UNLESS:
 * 1. You want to modify request context (see Part 1).
 * 2. You want to create a new middleware or type of procedure (see Part 3).
 *
 * TL;DR - This is where all the tRPC server stuff is created and plugged in. The pieces you will
 * need to use are documented accordingly near the end.
 */

import { Role, TeamRole } from "@prisma/client";
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { ZodError, z } from "zod";

import { auth, type Session } from "~/server/auth";
import { getClientIpFromHeaders } from "~/server/auth/rate-limit";
import { db } from "~/server/db";
import { errorIdOf } from "~/server/api/error-id";
import { RATE_LIMITED_MESSAGE } from "~/lib/rate-limit";
import {
  consumeRateLimit,
  ipClient,
  type RateLimitResult,
} from "~/server/rate-limit";

/**
 * 1. CONTEXT
 *
 * This section defines the "contexts" that are available in the backend API.
 *
 * These allow you to access things when processing a request, like the database, the session, etc.
 *
 * This helper generates the "internals" for a tRPC context. The API handler and RSC clients each
 * wrap this and provides the required context.
 *
 * @see https://trpc.io/docs/server/context
 */
export const createTRPCContext = async (opts: {
  headers: Headers;
  /**
   * Set when the request was authenticated with an API key (REST API, see
   * `src/server/rest`) instead of a session cookie. `session` then holds a
   * synthetic session of the key's user.
   */
  apiKeyId?: number;
}): Promise<{
  db: typeof db;
  session: Session | null;
  headers: Headers;
  apiKeyId?: number;
  /**
   * Website rate limit of this request; procedures fail with
   * TOO_MANY_REQUESTS when it is exceeded. Unset for contexts built by hand
   * (REST API, tests), which are limited elsewhere or not at all.
   */
  rateLimit?: RateLimitResult;
}> => {
  const session = await auth();

  // Counted once per HTTP request (a batch of procedures) or page render.
  const rateLimit = await consumeRateLimit(
    db,
    "web",
    session
      ? `user:${session.user.id}`
      : ipClient(getClientIpFromHeaders(opts.headers)),
  );

  return {
    db,
    session,
    rateLimit,
    ...opts,
  };
};

export type TRPCContext = Awaited<ReturnType<typeof createTRPCContext>>;

/**
 * 2. INITIALIZATION
 *
 * This is where the tRPC API is initialized, connecting the context and transformer. We also parse
 * ZodErrors so that you get typesafety on the frontend if your procedure fails due to validation
 * errors on the backend.
 */
const t = initTRPC.context<typeof createTRPCContext>().create({
  // only add the artificial dev delay in `next dev`, not in tests
  isDev: process.env.NODE_ENV === "development",
  transformer: superjson,
  errorFormatter({ shape, error }) {
    return {
      ...shape,
      data: {
        ...shape.data,
        zodError:
          error.cause instanceof ZodError ? z.flattenError(error.cause) : null,
        /** Id of the log entry; null for expected errors. */
        errorId: errorIdOf(error),
      },
    };
  },
});

/**
 * Create a server-side caller.
 *
 * @see https://trpc.io/docs/server/server-side-calls
 */
export const createCallerFactory = t.createCallerFactory;

/**
 * 3. ROUTER & PROCEDURE (THE IMPORTANT BIT)
 *
 * These are the pieces you use to build your tRPC API. You should import these a lot in the
 * "/src/server/api/routers" directory.
 */

/**
 * This is how you create new routers and sub-routers in your tRPC API.
 *
 * @see https://trpc.io/docs/router
 */
export const createTRPCRouter = t.router;

/**
 * Middleware for timing procedure execution and adding an artificial delay in development.
 *
 * You can remove this if you don't like it, but it can help catch unwanted waterfalls by simulating
 * network latency that would occur in production but not in local development.
 */
const timingMiddleware = t.middleware(async ({ next, path }) => {
  const start = Date.now();

  if (t._config.isDev) {
    // artificial delay in dev
    const waitMs = Math.floor(Math.random() * 400) + 100;
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }

  const result = await next();

  const end = Date.now();
  console.log(`[TRPC] ${path} took ${end - start}ms to execute`);

  return result;
});

/** Rejects requests above the website rate limit (see `createTRPCContext`). */
const rateLimitMiddleware = t.middleware(({ ctx, next }) => {
  if (ctx.rateLimit && !ctx.rateLimit.allowed) {
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: RATE_LIMITED_MESSAGE,
    });
  }
  return next();
});

/**
 * Public (unauthenticated) procedure
 *
 * This is the base piece you use to build new queries and mutations on your tRPC API. It does not
 * guarantee that a user querying is authorized, but you can still access user session data if they
 * are logged in.
 */
export const publicProcedure = t.procedure
  .use(rateLimitMiddleware)
  .use(timingMiddleware);

/**
 * Protected (authenticated) procedure
 *
 * If you want a query or mutation to ONLY be accessible to logged in users, use this. It verifies
 * the session is valid, re-loads the user from the database (so a demoted or deactivated user, or
 * the user of an API key, loses access immediately) and exposes `ctx.user = { id, role }`.
 *
 * @see https://trpc.io/docs/procedures
 */
export const protectedProcedure = t.procedure
  .use(rateLimitMiddleware)
  .use(timingMiddleware)
  .use(async ({ ctx, next }) => {
    if (!ctx.session?.user) {
      throw new TRPCError({ code: "UNAUTHORIZED" });
    }

    const userId = Number(ctx.session.user.id);
    if (!Number.isInteger(userId)) {
      throw new TRPCError({ code: "UNAUTHORIZED" });
    }

    const user = await ctx.db.user.findUnique({
      where: { id: userId, active: true },
      select: { id: true, role: true },
    });
    if (!user) {
      throw new TRPCError({ code: "UNAUTHORIZED" });
    }

    return next({
      ctx: {
        // infers the `session` as non-nullable
        session: { ...ctx.session, user: ctx.session.user },
        user,
      },
    });
  });

/**
 * Procedure for signed-in users only (session cookie), never for API keys.
 * Used for account-level actions such as managing the API keys themselves,
 * so a leaked key cannot create further keys.
 */
export const sessionProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (ctx.apiKeyId !== undefined) {
    throw new TRPCError({ code: "FORBIDDEN" });
  }
  return next();
});

/**
 * Admin procedure
 *
 * Only accessible to users with the global role ADMINISTRATOR.
 */
export const adminProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (ctx.user.role !== Role.ADMINISTRATOR) {
    throw new TRPCError({ code: "FORBIDDEN" });
  }
  return next();
});

/**
 * 4. AUTHORIZATION HELPERS
 *
 * Team-scoped authorization. Every resource belongs to exactly one team; callers must be a member of
 * that team with at least the required role.
 */
type AuthzCtx = {
  db: typeof db;
  user: { id: number; role: Role };
};

const TEAM_ROLE_RANK: Record<TeamRole, number> = {
  MEMBER: 0,
  ADMINISTRATOR: 1,
  OWNER: 2,
};

export function hasTeamRole(role: TeamRole, minRole: TeamRole) {
  return TEAM_ROLE_RANK[role] >= TEAM_ROLE_RANK[minRole];
}

/**
 * Returns the role of `userId` in the given team, or null if the user is not a member.
 */
export async function getMemberRole(
  database: typeof db,
  userId: number,
  teamId: number,
) {
  const member = await database.teamMember.findUnique({
    where: { userId_teamId: { userId, teamId } },
    select: { role: true },
  });
  return member?.role ?? null;
}

/**
 * Throws BAD_REQUEST unless `userId` is a member of `teamId`. Used for
 * assignees, who have to belong to the team of what they are assigned to.
 * `null`/`undefined` (nobody) always passes.
 */
export async function assertTeamMemberUser(
  database: typeof db,
  userId: number | null | undefined,
  teamId: number,
  message = "Invalid assignee.",
) {
  if (userId == null) return;
  if (!(await getMemberRole(database, userId, teamId))) {
    throw new TRPCError({ code: "BAD_REQUEST", message });
  }
}

/**
 * Returns the caller's role in the given team, or null if the caller is not a member.
 */
export async function getTeamRole(ctx: AuthzCtx, teamId: number) {
  return getMemberRole(ctx.db, ctx.user.id, teamId);
}

/**
 * Throws FORBIDDEN unless the caller is a member of `teamId` with at least `minRole`.
 * Returns the caller's team role.
 */
export async function assertTeamRole(
  ctx: AuthzCtx,
  teamId: number,
  minRole: TeamRole = TeamRole.MEMBER,
) {
  const role = await getTeamRole(ctx, teamId);
  if (!role || !hasTeamRole(role, minRole)) {
    throw new TRPCError({ code: "FORBIDDEN" });
  }
  return role;
}

export type TeamResource =
  | "instance"
  | "instanceField"
  | "instanceTask"
  | "signature"
  | "template"
  | "templateField"
  | "templateTask"
  | "project"
  | "projectTask"
  | "projectStatus"
  | "timeEntry"
  | "processSchedule"
  | "teamInvite"
  | "webhook"
  | "taskComment";

/**
 * Maps a resource id to the id of the team it belongs to. Throws NOT_FOUND if the resource does
 * not exist.
 */
export async function resolveTeamId(
  database: typeof db,
  resource: TeamResource,
  id: number,
): Promise<number> {
  let teamId: number | undefined;

  switch (resource) {
    case "instance":
      teamId = (
        await database.instanceTemplate.findUnique({
          where: { id },
          select: { teamId: true },
        })
      )?.teamId;
      break;
    case "instanceField":
      teamId = (
        await database.instanceField.findUnique({
          where: { id },
          select: { instance: { select: { teamId: true } } },
        })
      )?.instance.teamId;
      break;
    case "instanceTask":
      teamId = (
        await database.instanceTask.findUnique({
          where: { id },
          select: { instance: { select: { teamId: true } } },
        })
      )?.instance.teamId;
      break;
    case "signature":
      teamId = (
        await database.signature.findUnique({
          where: { id },
          select: { instance: { select: { teamId: true } } },
        })
      )?.instance.teamId;
      break;
    case "template":
      teamId = (
        await database.template.findUnique({
          where: { id },
          select: { teamId: true },
        })
      )?.teamId;
      break;
    case "templateField":
      teamId = (
        await database.templateField.findUnique({
          where: { id },
          select: { template: { select: { teamId: true } } },
        })
      )?.template.teamId;
      break;
    case "templateTask":
      teamId = (
        await database.templateTask.findUnique({
          where: { id },
          select: { template: { select: { teamId: true } } },
        })
      )?.template.teamId;
      break;
    case "project":
      teamId = (
        await database.project.findUnique({
          where: { id },
          select: { teamId: true },
        })
      )?.teamId;
      break;
    case "projectTask":
      teamId = (
        await database.projectTask.findUnique({
          where: { id },
          select: { project: { select: { teamId: true } } },
        })
      )?.project.teamId;
      break;
    case "projectStatus":
      teamId = (
        await database.projectStatus.findUnique({
          where: { id },
          select: { project: { select: { teamId: true } } },
        })
      )?.project.teamId;
      break;
    case "timeEntry":
      teamId = (
        await database.timeEntry.findUnique({
          where: { id },
          select: {
            task: { select: { project: { select: { teamId: true } } } },
          },
        })
      )?.task.project.teamId;
      break;
    case "processSchedule":
      teamId = (
        await database.processSchedule.findUnique({
          where: { id },
          select: { template: { select: { teamId: true } } },
        })
      )?.template.teamId;
      break;
    case "teamInvite":
      teamId = (
        await database.teamInvite.findUnique({
          where: { id },
          select: { teamId: true },
        })
      )?.teamId;
      break;
    case "webhook":
      teamId = (
        await database.webhook.findUnique({
          where: { id },
          select: { teamId: true },
        })
      )?.teamId;
      break;
    case "taskComment":
      teamId = (
        await database.taskComment.findUnique({
          where: { id },
          select: {
            task: { select: { project: { select: { teamId: true } } } },
          },
        })
      )?.task.project.teamId;
      break;
  }

  if (teamId === undefined) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }
  return teamId;
}

/**
 * Resolves the team of a resource and asserts the caller has at least `minRole` in it.
 * Returns the team id.
 */
export async function assertResourceRole(
  ctx: AuthzCtx,
  resource: TeamResource,
  id: number,
  minRole: TeamRole = TeamRole.MEMBER,
) {
  const teamId = await resolveTeamId(ctx.db, resource, id);
  await assertTeamRole(ctx, teamId, minRole);
  return teamId;
}

/**
 * Fields of a user that are safe to expose to other users.
 */
export const publicUserSelect = {
  id: true,
  userName: true,
  displayName: true,
} as const;
