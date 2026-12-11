import {
  adminProcedure,
  createTRPCRouter,
  protectedProcedure,
  publicUserSelect,
} from "~/server/api/trpc";
import { z } from "zod";
import { Role } from "@prisma/client";
import { hashPassword } from "~/server/auth/password";

export const userRouter = createTRPCRouter({
  // Protected (not admin-only) because team owners need the user directory to send invites.
  // Only non-secret fields are returned.
  findAll: protectedProcedure.query(async ({ ctx }) => {
    return ctx.db.user.findMany({
      select: {
        ...publicUserSelect,
        role: true,
        authMethodId: true,
        createdAt: true,
      },
    });
  }),

  find: protectedProcedure
    .input(z.object({ id: z.number() }))
    .query(async ({ ctx, input }) => {
      return ctx.db.user.findUnique({
        where: { id: input.id },
        select: publicUserSelect,
      });
    }),

  exists: adminProcedure
    .input(z.object({ userName: z.string() }))
    .mutation(async ({ ctx, input }) => {
      return ctx.db.user
        .findFirst({ where: { userName: input.userName } })
        .then((user) => {
          return user != null;
        });
    }),

  create: adminProcedure
    .input(
      z.object({
        userName: z.string(),
        displayName: z.string(),
        role: z.nativeEnum(Role),
        authMethod: z.number(),
        password: z.string().nullable(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const user = await ctx.db.user.create({
        data: {
          userName: input.userName,
          displayName: input.displayName,
          role: input.role,
          authMethodId: input.authMethod,
          password: input.password && (await hashPassword(input.password)),
        },
      });

      if (!user) return null;
      const team = await ctx.db.team.create({
        data: {
          name: input.userName,
          createdById: Number(user.id),
          personal: true,
        },
      });

      if (!team) return null;
      const teamMember = await ctx.db.teamMember.create({
        data: {
          userId: team.createdById ?? 0,
          teamId: team.id,
          role: "OWNER",
        },
      });

      if (!teamMember) return null;
      return user;
    }),

  delete: adminProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await ctx.db.team.deleteMany({
        where: {
          AND: [{ createdById: input.id }, { personal: true }],
        },
      });
      return ctx.db.user.deleteMany({ where: { id: input.id } });
    }),

  // Role of the calling user, freshly loaded from the database by protectedProcedure.
  getRole: protectedProcedure.query(({ ctx }) => {
    return ctx.user.role;
  }),

  updateRole: adminProcedure
    .input(z.object({ id: z.number(), role: z.nativeEnum(Role) }))
    .mutation(async ({ ctx, input }) => {
      return ctx.db.user.update({
        where: { id: input.id },
        data: { role: input.role },
      });
    }),
});
