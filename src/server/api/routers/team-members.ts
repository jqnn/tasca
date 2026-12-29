import {
  assertTeamRole,
  createTRPCRouter,
  getMemberRole,
  getTeamRole,
  protectedProcedure,
  publicUserSelect,
} from "~/server/api/trpc";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  id,
  idInput,
  teamMemberKeyInput,
  updateTeamMemberRoleInput,
} from "~/lib/validators";
import { actorOf, audit } from "~/server/audit";
import { transferTeamOwnership } from "~/server/team-ownership";

export const teamMemberRouter = createTRPCRouter({
  findAll: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    await assertTeamRole(ctx, input.id);
    return ctx.db.teamMember.findMany({
      where: { teamId: input.id },
      include: {
        // only active members can become the owner
        user: { select: { ...publicUserSelect, active: true } },
      },
    });
  }),

  remove: protectedProcedure
    .input(teamMemberKeyInput)
    .mutation(async ({ ctx, input }) => {
      // members may leave a team themselves; owners may remove other members.
      // The owner can never be removed: they hand the team over first (see
      // `transferOwnership`) or delete it.
      const callerRole = await assertTeamRole(ctx, input.teamId);
      if (input.userId !== ctx.user.id && callerRole !== "OWNER") {
        throw new TRPCError({ code: "FORBIDDEN" });
      }
      const targetRole =
        input.userId === ctx.user.id
          ? callerRole
          : await getMemberRole(ctx.db, input.userId, input.teamId);
      if (targetRole === "OWNER") {
        throw new TRPCError({ code: "FORBIDDEN" });
      }

      const result = await ctx.db.teamMember.deleteMany({
        where: {
          AND: [{ userId: input.userId }, { teamId: input.teamId }],
        },
      });
      if (result.count > 0) {
        await audit(ctx.db, {
          action:
            input.userId === ctx.user.id ? "MEMBER_LEFT" : "MEMBER_REMOVED",
          actor: actorOf(ctx),
          target: { userId: input.userId },
          team: { id: input.teamId },
        });
      }
      return result;
    }),

  updateRole: protectedProcedure
    .input(updateTeamMemberRoleInput)
    .mutation(async ({ ctx, input }) => {
      await assertTeamRole(ctx, input.teamId, "OWNER");
      // ownership only moves with `transferOwnership`
      const targetRole = await getMemberRole(
        ctx.db,
        input.userId,
        input.teamId,
      );
      if (input.role === "OWNER" || !targetRole || targetRole === "OWNER") {
        throw new TRPCError({ code: "FORBIDDEN" });
      }

      const result = await ctx.db.teamMember.updateMany({
        where: {
          AND: [{ userId: input.userId }, { teamId: input.teamId }],
        },
        data: {
          role: input.role,
        },
      });
      if (result.count > 0 && targetRole !== input.role) {
        await audit(ctx.db, {
          action: "MEMBER_ROLE_CHANGED",
          actor: actorOf(ctx),
          target: { userId: input.userId },
          team: { id: input.teamId },
          details: { from: targetRole, to: input.role },
        });
      }
      return result;
    }),

  /**
   * Hands the team over to another member. The caller, its owner until then,
   * stays as an administrator and may leave the team afterwards.
   */
  transferOwnership: protectedProcedure
    .input(teamMemberKeyInput)
    .mutation(async ({ ctx, input }) => {
      await assertTeamRole(ctx, input.teamId, "OWNER");
      await transferTeamOwnership(ctx, { ...input, fromUserId: ctx.user.id });
      return { ownerId: input.userId };
    }),

  isMemberMutation: protectedProcedure
    .input(teamMemberKeyInput)
    .mutation(async ({ ctx, input }) => {
      await assertTeamRole(ctx, input.teamId);
      return (
        (await ctx.db.teamMember.findUnique({
          where: {
            userId_teamId: {
              userId: input.userId,
              teamId: input.teamId,
            },
          },
        })) != null
      );
    }),

  // Role of the calling user in the given team, or null if not a member.
  getRole: protectedProcedure
    .input(z.object({ teamId: id }))
    .query(async ({ ctx, input }) => {
      return getTeamRole(ctx, input.teamId);
    }),
});
