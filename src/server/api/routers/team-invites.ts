import {
  assertTeamRole,
  createTRPCRouter,
  getTeamRole,
  protectedProcedure,
  publicUserSelect,
} from "~/server/api/trpc";
import { TRPCError } from "@trpc/server";
import { createTeamInviteInput, idInput } from "~/lib/validators";
import { withConflict } from "~/server/api/prisma-errors";
import { actorOf, audit } from "~/server/audit";

export const teamInvitesRouter = createTRPCRouter({
  // invites of the calling user
  findUsers: protectedProcedure.query(async ({ ctx }) => {
    return ctx.db.teamInvite.findMany({
      where: { userId: ctx.user.id },
      include: {
        team: { select: { id: true, name: true } },
      },
    });
  }),

  findTeams: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    await assertTeamRole(ctx, input.id, "OWNER");
    return ctx.db.teamInvite.findMany({
      where: { teamId: input.id },
      include: {
        user: { select: publicUserSelect },
      },
    });
  }),

  create: protectedProcedure
    .input(createTeamInviteInput)
    .mutation(async ({ ctx, input }) => {
      await assertTeamRole(ctx, input.teamId, "OWNER");
      const invite = await ctx.db.$transaction(async (tx) => {
        const member = await tx.teamMember.findUnique({
          where: {
            userId_teamId: { userId: input.userId, teamId: input.teamId },
          },
          select: { userId: true },
        });
        if (member) {
          throw new TRPCError({
            code: "CONFLICT",
            message: "The user is already a member of this team.",
          });
        }

        return withConflict(
          () =>
            tx.teamInvite.create({
              data: {
                userId: input.userId,
                teamId: input.teamId,
              },
            }),
          "The user has already been invited to this team.",
        );
      });
      await audit(ctx.db, {
        action: "MEMBER_INVITED",
        actor: actorOf(ctx),
        target: { userId: invite.userId },
        team: { id: invite.teamId },
      });
      return invite;
    }),

  accept: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const accepted = await ctx.db.$transaction(async (tx) => {
      const invite = await tx.teamInvite.findUnique({
        where: { id: input.id },
      });
      if (!invite) return null;
      if (invite.userId !== ctx.user.id) {
        throw new TRPCError({ code: "FORBIDDEN" });
      }

      // Idempotent: if the user already joined in the meantime, keep the
      // existing membership (and role) and just consume the invite.
      await tx.teamMember.upsert({
        where: {
          userId_teamId: { userId: invite.userId, teamId: invite.teamId },
        },
        create: {
          userId: invite.userId,
          teamId: invite.teamId,
        },
        update: {},
      });

      return tx.teamInvite.delete({
        where: { id: input.id },
      });
    });
    if (accepted) {
      await audit(ctx.db, {
        action: "INVITE_ACCEPTED",
        actor: actorOf(ctx),
        target: { userId: accepted.userId },
        team: { id: accepted.teamId },
      });
    }
    return accepted;
  }),

  delete: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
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

    const result = await ctx.db.teamInvite.deleteMany({
      where: { id: input.id },
    });
    if (result.count > 0) {
      await audit(ctx.db, {
        action:
          invite.userId === ctx.user.id ? "INVITE_DECLINED" : "INVITE_REVOKED",
        actor: actorOf(ctx),
        target: { userId: invite.userId },
        team: { id: invite.teamId },
      });
    }
    return result;
  }),
});
