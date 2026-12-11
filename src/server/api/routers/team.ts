import {
  assertTeamRole,
  createTRPCRouter,
  protectedProcedure,
  publicUserSelect,
} from "~/server/api/trpc";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

export const teamRouter = createTRPCRouter({
  findAll: protectedProcedure.query(async ({ ctx }) => {
    return ctx.db.teamMember.findMany({
      where: { userId: ctx.user.id },
      include: {
        team: {
          include: {
            createdBy: { select: publicUserSelect },
            TeamMember: true,
          },
        },
      },
    });
  }),

  find: protectedProcedure
    .input(z.object({ id: z.number() }))
    .query(async ({ ctx, input }) => {
      await assertTeamRole(ctx, input.id);
      return ctx.db.team.findUnique({
        where: { id: input.id },
        include: {
          createdBy: { select: publicUserSelect },
          TeamMember: true,
        },
      });
    }),

  create: protectedProcedure
    .input(
      z.object({
        name: z.string(),
        description: z.string().nullable(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (ctx.user.role === "USER") {
        throw new TRPCError({ code: "FORBIDDEN" });
      }

      const project = await ctx.db.team.create({
        data: {
          name: input.name,
          description: input.description,
          createdById: ctx.user.id,
        },
      });

      if (!project) return null;
      const user = await ctx.db.teamMember.create({
        data: {
          userId: project.createdById ?? 0,
          teamId: project.id,
          role: "OWNER",
        },
      });

      if (!user) return null;
      return project;
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await assertTeamRole(ctx, input.id, "OWNER");
      return ctx.db.team.delete({ where: { id: input.id } });
    }),
});
