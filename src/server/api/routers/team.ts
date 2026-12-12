import {
  assertTeamRole,
  createTRPCRouter,
  protectedProcedure,
  publicUserSelect,
} from "~/server/api/trpc";
import { TRPCError } from "@trpc/server";
import { createTeamInput, idInput } from "~/lib/validators";
import { actorOf, audit } from "~/server/audit";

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
      const created = await ctx.db.$transaction(async (tx) => {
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
      await audit(ctx.db, {
        action: "TEAM_CREATED",
        actor: actorOf(ctx),
        target: { id: created.id, name: created.name },
        team: { id: created.id, name: created.name },
      });
      return created;
    }),

  delete: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await assertTeamRole(ctx, input.id, "OWNER");
    const team = await ctx.db.team.delete({ where: { id: input.id } });
    await audit(ctx.db, {
      action: "TEAM_DELETED",
      actor: actorOf(ctx),
      target: { id: team.id, name: team.name },
      team: { id: team.id, name: team.name },
    });
    return team;
  }),
});
