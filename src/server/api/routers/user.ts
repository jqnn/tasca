import { TRPCError } from "@trpc/server";
import {
  createTRPCRouter,
  protectedProcedure,
  publicProcedure,
} from "~/server/api/trpc";
import { hashPassword } from "~/lib/utils";
import {
  createUserInput,
  idInput,
  searchUsersInput,
  updateUserRoleInput,
  userExistsInput,
} from "~/lib/validators";
import { isUniqueViolation } from "~/server/api/prisma-errors";

export const userRouter = createTRPCRouter({
  findAll: publicProcedure.query(async ({ ctx }) => {
    return ctx.db.user.findMany();
  }),

  find: publicProcedure.input(idInput).query(async ({ ctx, input }) => {
    return ctx.db.user.findUnique({ where: { id: input.id } });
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
        select: { id: true, userName: true, displayName: true },
        orderBy: { userName: "asc" },
        take: input.take,
      });
    }),

  exists: publicProcedure
    .input(userExistsInput)
    .mutation(async ({ ctx, input }) => {
      return ctx.db.user
        .findFirst({ where: { userName: input.userName } })
        .then((user) => {
          return user != null;
        });
    }),

  create: publicProcedure
    .input(createUserInput)
    .mutation(async ({ ctx, input }) => {
      try {
        return await ctx.db.$transaction(async (tx) => {
          const user = await tx.user.create({
            data: {
              userName: input.userName,
              displayName: input.displayName,
              role: input.role,
              authMethodId: input.authMethod,
              password: input.password && hashPassword(input.password),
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

  delete: publicProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    return ctx.db.$transaction(async (tx) => {
      await tx.team.deleteMany({
        where: {
          AND: [{ createdById: input.id }, { personal: true }],
        },
      });
      return tx.user.deleteMany({ where: { id: input.id } });
    });
  }),

  getRole: publicProcedure.input(idInput).query(async ({ ctx, input }) => {
    return ctx.db.user.findUnique({ where: { id: input.id } }).then((user) => {
      if (!user) return "USER";
      return user.role;
    });
  }),

  updateRole: publicProcedure
    .input(updateUserRoleInput)
    .mutation(async ({ ctx, input }) => {
      return ctx.db.user.update({
        where: { id: input.id },
        data: { role: input.role },
      });
    }),
});
