import { TRPCError } from "@trpc/server";
import {
  adminProcedure,
  createTRPCRouter,
  protectedProcedure,
  publicUserSelect,
} from "~/server/api/trpc";
import { hashPassword } from "~/server/auth/password";
import {
  createUserInput,
  idInput,
  searchUsersInput,
  updateUserRoleInput,
  userExistsInput,
} from "~/lib/validators";
import { isUniqueViolation } from "~/server/api/prisma-errors";
import { assertNotProtectedDemoUser } from "~/server/demo/guard";
import { actorOf, audit } from "~/server/audit";

export const userRouter = createTRPCRouter({
  // Full user directory for the admin area; the invite dialog uses `search`.
  // Only non-secret fields are returned.
  findAll: adminProcedure.query(async ({ ctx }) => {
    return ctx.db.user.findMany({
      select: {
        ...publicUserSelect,
        role: true,
        authMethodId: true,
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
   * need to download the whole user table. Never returns secrets.
   */
  search: protectedProcedure
    .input(searchUsersInput)
    .query(async ({ ctx, input }) => {
      return ctx.db.user.findMany({
        where: {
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
      try {
        const created = await ctx.db.$transaction(async (tx) => {
          const user = await tx.user.create({
            data: {
              userName: input.userName,
              displayName: input.displayName,
              role: input.role,
              authMethodId: input.authMethod,
              password,
            },
          });

          const team = await tx.team.create({
            data: {
              name: input.userName,
              createdById: user.id,
              personal: true,
            },
          });

          await tx.teamMember.create({
            data: {
              userId: user.id,
              teamId: team.id,
              role: "OWNER",
            },
          });

          return user;
        });
        await audit(ctx.db, {
          action: "USER_CREATED",
          actor: actorOf(ctx),
          target: { id: created.id, name: created.userName },
          details: { role: created.role },
        });
        return created;
      } catch (error) {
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

  delete: adminProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await assertNotProtectedDemoUser(ctx.db, input.id);
    const target = await ctx.db.user.findUnique({
      where: { id: input.id },
      select: { userName: true },
    });
    const result = await ctx.db.$transaction(async (tx) => {
      await tx.team.deleteMany({
        where: {
          AND: [{ createdById: input.id }, { personal: true }],
        },
      });
      return tx.user.deleteMany({ where: { id: input.id } });
    });
    if (result.count > 0) {
      await audit(ctx.db, {
        action: "USER_DELETED",
        actor: actorOf(ctx),
        target: { id: input.id, name: target?.userName ?? null },
      });
    }
    return result;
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
});
