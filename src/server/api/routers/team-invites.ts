import {
  assertTeamRole,
  createTRPCRouter,
  getTeamRole,
  protectedProcedure,
  publicUserSelect,
} from "~/server/api/trpc";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

export const teamInvitesRouter = createTRPCRouter({
  // invites of the calling user
  findUsers: protectedProcedure.query(async ({ ctx }) => {
    return ctx.db.teamInvite.findMany({
      where: { userId: ctx.user.id },
      include: {
        team: true,
      },
    });
  }),

  findTeams: protectedProcedure
    .input(z.object({ id: z.number() }))
    .query(async ({ ctx, input }) => {
      await assertTeamRole(ctx, input.id, "OWNER");
      return ctx.db.teamInvite.findMany({
        where: { teamId: Number(input.id) },
        include: {
          user: { select: publicUserSelect },
        },
      });
    }),

  create: protectedProcedure
    .input(
      z.object({
        userId: z.number(),
        teamId: z.number(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await assertTeamRole(ctx, input.teamId, "OWNER");
      return ctx.db.teamInvite.create({
        data: {
          userId: input.userId,
          teamId: input.teamId,
        },
      });
    }),

  accept: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const invite = await ctx.db.teamInvite.findUnique({
        where: { id: input.id },
      });
      if (!invite) return null;
      if (invite.userId !== ctx.user.id) {
        throw new TRPCError({ code: "FORBIDDEN" });
      }

      const team = await ctx.db.teamMember.create({
        data: {
          userId: invite.userId,
          teamId: invite.teamId,
        },
      });
      if (!team) return null;

      return ctx.db.teamInvite.delete({
        where: { id: input.id },
      });
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      // the invitee may decline, the team owner may revoke
      const invite = await ctx.db.teamInvite.findUnique({
        where: { id: input.id },
        select: { userId: true, teamId: true },
      });
      if (!invite) {
        throw new TRPCError({ code: "NOT_FOUND" });
      }
      if (
        invite.userId !== ctx.user.id &&
        (await getTeamRole(ctx, invite.teamId)) !== "OWNER"
      ) {
        throw new TRPCError({ code: "FORBIDDEN" });
      }

      return ctx.db.teamInvite.deleteMany({
        where: { id: input.id },
      });
    }),
});
