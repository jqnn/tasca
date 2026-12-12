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
        return await ctx.db.$transaction(async (tx) => {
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
    return ctx.db.$transaction(async (tx) => {
      await tx.team.deleteMany({
        where: {
          AND: [{ createdById: input.id }, { personal: true }],
        },
      });
      return tx.user.deleteMany({ where: { id: input.id } });
    });
  }),

  // Role of the calling user, freshly loaded from the database by protectedProcedure.
  getRole: protectedProcedure.query(({ ctx }) => {
    return ctx.user.role;
  }),

  updateRole: adminProcedure
    .input(updateUserRoleInput)
    .mutation(async ({ ctx, input }) => {
      await assertNotProtectedDemoUser(ctx.db, input.id);
      return ctx.db.user.update({
        where: { id: input.id },
        data: { role: input.role },
      });
    }),
});
