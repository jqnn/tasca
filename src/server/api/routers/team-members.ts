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
import { TeamRole } from "@prisma/client";

export const teamMemberRouter = createTRPCRouter({
  findAll: protectedProcedure
    .input(z.object({ id: z.number() }))
    .query(async ({ ctx, input }) => {
      await assertTeamRole(ctx, input.id);
      return ctx.db.teamMember.findMany({
        where: { teamId: Number(input.id) },
        include: {
          user: { select: publicUserSelect },
        },
      });
    }),

  remove: protectedProcedure
    .input(z.object({ userId: z.number(), teamId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      // members may leave a team themselves; owners may remove other members.
      // The owner can never be removed (the team has to be deleted instead).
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

      return ctx.db.teamMember.deleteMany({
        where: {
          AND: [{ userId: input.userId }, { teamId: input.teamId }],
        },
      });
    }),

  updateRole: protectedProcedure
    .input(
      z.object({
        userId: z.number(),
        teamId: z.number(),
        role: z.nativeEnum(TeamRole),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await assertTeamRole(ctx, input.teamId, "OWNER");
      // ownership cannot be granted or taken away via role updates
      const targetRole = await getMemberRole(
        ctx.db,
        input.userId,
        input.teamId,
      );
      if (input.role === "OWNER" || !targetRole || targetRole === "OWNER") {
        throw new TRPCError({ code: "FORBIDDEN" });
      }

      return ctx.db.teamMember.updateMany({
        where: {
          AND: [{ userId: input.userId }, { teamId: input.teamId }],
        },
        data: {
          role: input.role,
        },
      });
    }),

  isMember: protectedProcedure
    .input(z.object({ userId: z.number(), teamId: z.number() }))
    .query(async ({ ctx, input }) => {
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

  isMemberMutation: protectedProcedure
    .input(z.object({ userId: z.number(), teamId: z.number() }))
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
    .input(z.object({ teamId: z.number() }))
    .query(async ({ ctx, input }) => {
      return getTeamRole(ctx, input.teamId);
    }),
});
