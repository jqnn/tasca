import {
  assertTeamRole,
  createTRPCRouter,
  protectedProcedure,
  publicUserSelect,
} from "~/server/api/trpc";
import { TRPCError } from "@trpc/server";
import { createTeamInput, idInput } from "~/lib/validators";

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

  find: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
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
    .input(createTeamInput)
    .mutation(async ({ ctx, input }) => {
      if (ctx.user.role === "USER") {
        throw new TRPCError({ code: "FORBIDDEN" });
      }

      const createdById = ctx.user.id;
      return ctx.db.$transaction(async (tx) => {
        const team = await tx.team.create({
          data: {
            name: input.name,
            description: input.description,
            createdById,
          },
        });

        await tx.teamMember.create({
          data: {
            userId: createdById,
            teamId: team.id,
            role: "OWNER",
          },
        });

        return team;
      });
    }),

  delete: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await assertTeamRole(ctx, input.id, "OWNER");
    return ctx.db.team.delete({ where: { id: input.id } });
  }),
});
