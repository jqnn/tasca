import type { Prisma } from "@prisma/client";
import { TRPCError } from "@trpc/server";
import {
  adminProcedure,
  createTRPCRouter,
  protectedProcedure,
  publicUserSelect,
  sessionProcedure,
} from "~/server/api/trpc";
import { endOtherSessions } from "~/server/auth";
import { hashPassword, verifyPassword } from "~/server/auth/password";
import {
  getClientIpFromHeaders,
  isLoginRateLimited,
  loginRateLimitKey,
  recordFailedLogin,
  resetAllFailedLogins,
} from "~/server/auth/rate-limit";
import {
  changePasswordInput,
  createUserInput,
  idInput,
  resetPasswordInput,
  searchUsersInput,
  setUserActiveInput,
  updateProfileImageInput,
  updateUserEmailInput,
  updateUserRoleInput,
  userExistsInput,
} from "~/lib/validators";
import {
  EMAIL_TAKEN_MESSAGE,
  PASSWORD_LOCKED_MESSAGE,
  WRONG_PASSWORD_MESSAGE,
} from "~/lib/user-errors";
import { isImageDataUrl } from "~/server/avatar";
import { isUniqueViolation } from "~/server/api/prisma-errors";
import {
  assertNotProtectedDemoUser,
  assertProfileImageAllowedInDemo,
} from "~/server/demo/guard";
import { actorOf, audit } from "~/server/audit";
import { getSettings } from "~/server/settings";
import { createUserRecord } from "~/server/users";
import { isMailConfigured } from "~/server/mail";
import { z } from "zod";

/** Whether a unique violation concerns the email address. */
function isEmailViolation(error: Prisma.PrismaClientKnownRequestError) {
  // the driver reports the name of the index
  const { driverAdapterError } = (error.meta ?? {}) as {
    driverAdapterError?: { cause?: { constraint?: { index?: string } } };
  };
  return (
    driverAdapterError?.cause?.constraint?.index?.includes("email") ?? false
  );
}

function emailTakenError(cause: unknown) {
  return new TRPCError({
    code: "CONFLICT",
    message: EMAIL_TAKEN_MESSAGE,
    cause,
  });
}

/** Passwords of directory users live in LDAP/AD, not in tasca. */
function directoryPasswordError() {
  return new TRPCError({
    code: "BAD_REQUEST",
    message: "Directory users have their password in LDAP/AD.",
  });
}

export const userRouter = createTRPCRouter({
  // Full user directory for the admin area; the invite dialog uses `search`.
  // Only non-secret fields are returned.
  findAll: adminProcedure.query(async ({ ctx }) => {
    return ctx.db.user.findMany({
      select: {
        ...publicUserSelect,
        role: true,
        active: true,
        email: true,
        authMethodId: true,
        authMethod: { select: { type: true } },
        createdAt: true,
      },
    });
  }),

  find: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    return ctx.db.user.findUnique({
      where: { id: input.id },
      select: publicUserSelect,
    });
  }),

  /**
   * Server-side user lookup (e.g. for the invite dialog) so clients do not
   * need to download the whole user table. Never returns secrets or
   * deactivated users.
   */
  search: protectedProcedure
    .input(searchUsersInput)
    .query(async ({ ctx, input }) => {
      return ctx.db.user.findMany({
        where: {
          active: true,
          OR: [
            { userName: { contains: input.query } },
            { displayName: { contains: input.query } },
          ],
        },
        select: publicUserSelect,
        orderBy: { userName: "asc" },
        take: input.take,
      });
    }),

  exists: adminProcedure
    .input(userExistsInput)
    .mutation(async ({ ctx, input }) => {
      return ctx.db.user
        .findFirst({ where: { userName: input.userName } })
        .then((user) => {
          return user != null;
        });
    }),

  create: adminProcedure
    .input(createUserInput)
    .mutation(async ({ ctx, input }) => {
      // hash outside the transaction: argon2 is deliberately slow
      const password = input.password && (await hashPassword(input.password));
      const settings = await getSettings(ctx.db);
      // directory users get their address from LDAP/AD on sign-in and sync
      const authMethod = await ctx.db.authMethod.findUnique({
        where: { id: input.authMethod },
        select: { type: true },
      });
      const email = authMethod?.type === "LOCAL" ? input.email : null;
      try {
        const created = await ctx.db.$transaction((tx) =>
          createUserRecord(
            tx,
            {
              userName: input.userName,
              displayName: input.displayName,
              role: input.role,
              authMethodId: input.authMethod,
              password,
              email,
            },
            { personalTeam: settings.personalTeamOnCreate },
          ),
        );
        await audit(ctx.db, {
          action: "USER_CREATED",
          actor: actorOf(ctx),
          target: { id: created.id, name: created.userName },
          details: {
            role: created.role,
            personalTeam: settings.personalTeamOnCreate,
          },
        });
        return created;
      } catch (error) {
        if (isUniqueViolation(error) && isEmailViolation(error)) {
          throw emailTakenError(error);
        }
        if (isUniqueViolation(error)) {
          throw new TRPCError({
            code: "CONFLICT",
            message: "A user with this user name already exists.",
            cause: error,
          });
        }
        throw error;
      }
    }),

  /**
   * Deactivates or reactivates a user. Users are never deleted: their
   * processes, tasks and audit entries keep pointing at them. Deactivating
   * ends their sessions at once; API keys are rejected while they are
   * inactive (see `authenticateApiKey`) and work again after reactivation.
   */
  setActive: adminProcedure
    .input(setUserActiveInput)
    .mutation(async ({ ctx, input }) => {
      if (!input.active && input.id === ctx.user.id) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "You cannot deactivate your own account.",
        });
      }
      await assertNotProtectedDemoUser(ctx.db, input.id);
      const before = await ctx.db.user.findUnique({
        where: { id: input.id },
        select: { active: true, userName: true },
      });
      if (!before) throw new TRPCError({ code: "NOT_FOUND" });
      if (before.active === input.active) return { active: input.active };

      await ctx.db.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: input.id },
          data: { active: input.active },
        });
        if (!input.active) {
          await tx.session.deleteMany({ where: { userId: input.id } });
        }
      });
      await audit(ctx.db, {
        action: input.active ? "USER_ACTIVATED" : "USER_DEACTIVATED",
        actor: actorOf(ctx),
        target: { id: input.id, name: before.userName },
      });
      return { active: input.active };
    }),

  // Role of the calling user, freshly loaded from the database by protectedProcedure.
  getRole: protectedProcedure.query(({ ctx }) => {
    return ctx.user.role;
  }),

  updateRole: adminProcedure
    .input(updateUserRoleInput)
    .mutation(async ({ ctx, input }) => {
      await assertNotProtectedDemoUser(ctx.db, input.id);
      const before = await ctx.db.user.findUnique({
        where: { id: input.id },
        select: { role: true, userName: true },
      });
      const user = await ctx.db.user.update({
        where: { id: input.id },
        data: { role: input.role },
      });
      if (before && before.role !== input.role) {
        await audit(ctx.db, {
          action: "USER_ROLE_CHANGED",
          actor: actorOf(ctx),
          target: { id: input.id, name: before.userName },
          details: { from: before.role, to: input.role },
        });
      }
      return user;
    }),

  /** Sets or removes a local user's email address. */
  updateEmail: adminProcedure
    .input(updateUserEmailInput)
    .mutation(async ({ ctx, input }) => {
      await assertNotProtectedDemoUser(ctx.db, input.id);
      const before = await ctx.db.user.findUnique({
        where: { id: input.id },
        select: {
          email: true,
          userName: true,
          authMethod: { select: { type: true } },
        },
      });
      if (!before) throw new TRPCError({ code: "NOT_FOUND" });
      if (before.authMethod.type !== "LOCAL") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Directory users get their email address from LDAP/AD.",
        });
      }
      if (before.email === input.email) return { email: before.email };

      try {
        await ctx.db.user.update({
          where: { id: input.id },
          data: { email: input.email },
        });
      } catch (error) {
        if (isUniqueViolation(error)) throw emailTakenError(error);
        throw error;
      }
      await audit(ctx.db, {
        action: "USER_EMAIL_CHANGED",
        actor: actorOf(ctx),
        target: { id: input.id, name: before.userName },
      });
      return { email: input.email };
    }),

  /**
   * Changes the caller's own password and signs them out on their other
   * devices. Only in a browser session: an API key is not enough. Wrong
   * current passwords count like failed logins.
   */
  changePassword: sessionProcedure
    .input(changePasswordInput)
    .mutation(async ({ ctx, input }) => {
      await assertNotProtectedDemoUser(ctx.db, ctx.user.id);
      const user = await ctx.db.user.findUnique({
        where: { id: ctx.user.id },
        select: {
          userName: true,
          password: true,
          authMethod: { select: { type: true } },
        },
      });
      if (!user) throw new TRPCError({ code: "NOT_FOUND" });
      if (user.authMethod.type !== "LOCAL" || !user.password) {
        throw directoryPasswordError();
      }

      const limitKey = loginRateLimitKey(
        user.userName,
        getClientIpFromHeaders(ctx.headers),
      );
      if (isLoginRateLimited(limitKey)) {
        // not TOO_MANY_REQUESTS: that is the website's general rate limit
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: PASSWORD_LOCKED_MESSAGE,
        });
      }
      if (!(await verifyPassword(user.password, input.currentPassword)).valid) {
        recordFailedLogin(limitKey);
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: WRONG_PASSWORD_MESSAGE,
        });
      }

      await ctx.db.user.update({
        where: { id: ctx.user.id },
        data: { password: await hashPassword(input.newPassword) },
      });
      resetAllFailedLogins(user.userName);
      await endOtherSessions(ctx.user.id);
      await audit(ctx.db, {
        action: "USER_PASSWORD_CHANGED",
        actor: actorOf(ctx),
        target: { id: ctx.user.id, name: user.userName },
      });
    }),

  /**
   * Gives a local user a new password, e.g. because they forgot theirs, and
   * signs them out everywhere. Administrators change their own password with
   * `changePassword`, which asks for the current one.
   */
  resetPassword: adminProcedure
    .input(resetPasswordInput)
    .mutation(async ({ ctx, input }) => {
      if (input.id === ctx.user.id) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Change your own password in the user menu.",
        });
      }
      await assertNotProtectedDemoUser(ctx.db, input.id);
      const user = await ctx.db.user.findUnique({
        where: { id: input.id },
        select: { userName: true, authMethod: { select: { type: true } } },
      });
      if (!user) throw new TRPCError({ code: "NOT_FOUND" });
      if (user.authMethod.type !== "LOCAL") throw directoryPasswordError();

      const password = await hashPassword(input.password);
      await ctx.db.$transaction(async (tx) => {
        await tx.user.update({ where: { id: input.id }, data: { password } });
        await tx.session.deleteMany({ where: { userId: input.id } });
      });
      // whoever forgot the password may have locked themselves out
      resetAllFailedLogins(user.userName);
      await audit(ctx.db, {
        action: "USER_PASSWORD_RESET",
        actor: actorOf(ctx),
        target: { id: input.id, name: user.userName },
      });
    }),

  /** Sets or removes the caller's own profile picture. */
  updateProfileImage: protectedProcedure
    .input(updateProfileImageInput)
    .mutation(async ({ ctx, input }) => {
      assertProfileImageAllowedInDemo();
      if (input.image && !isImageDataUrl(input.image)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "The profile picture is not a PNG, JPEG or WebP image.",
        });
      }
      await ctx.db.user.update({
        where: { id: ctx.user.id },
        data: { image: input.image },
      });
      return { image: input.image };
    }),

  /** The caller's e-mail notification preference and whether e-mails can be sent. */
  notificationSettings: protectedProcedure.query(async ({ ctx }) => {
    const [user, settings] = await Promise.all([
      ctx.db.user.findUnique({
        where: { id: ctx.user.id },
        select: { email: true, emailNotifications: true },
      }),
      getSettings(ctx.db),
    ]);
    return {
      email: user?.email ?? null,
      emailNotifications: user?.emailNotifications ?? false,
      available: isMailConfigured() && settings.emailNotifications,
    };
  }),

  updateNotificationSettings: protectedProcedure
    .input(z.object({ emailNotifications: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      await ctx.db.user.update({
        where: { id: ctx.user.id },
        data: { emailNotifications: input.emailNotifications },
      });
      return { emailNotifications: input.emailNotifications };
    }),
});
