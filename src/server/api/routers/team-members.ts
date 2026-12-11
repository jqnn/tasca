import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";
import { z } from "zod";
import {
  idInput,
  teamMemberKeyInput,
  updateTeamMemberRoleInput,
} from "~/lib/validators";

export const teamMemberRouter = createTRPCRouter({
  findAll: publicProcedure.input(idInput).query(async ({ ctx, input }) => {
    return ctx.db.teamMember.findMany({
      where: { teamId: input.id },
      include: {
        user: true,
      },
    });
  }),

  remove: publicProcedure
    .input(teamMemberKeyInput)
    .mutation(async ({ ctx, input }) => {
      return ctx.db.teamMember.deleteMany({
        where: {
          AND: [{ userId: input.userId }, { teamId: input.teamId }],
        },
      });
    }),

  updateRole: publicProcedure
    .input(updateTeamMemberRoleInput)
    .mutation(async ({ ctx, input }) => {
      return ctx.db.teamMember.updateMany({
        where: {
          AND: [{ userId: input.userId }, { teamId: input.teamId }],
        },
        data: {
          role: input.role,
        },
      });
    }),

  isMember: publicProcedure
    .input(z.object({ userId: z.number(), teamId: z.number() }))
    .query(async ({ ctx, input }) => {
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

  isMemberMutation: publicProcedure
    .input(teamMemberKeyInput)
    .mutation(async ({ ctx, input }) => {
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

  getRole: publicProcedure
    .input(teamMemberKeyInput)
    .query(async ({ ctx, input }) => {
      return ctx.db.teamMember
        .findUnique({
          where: {
            userId_teamId: {
              userId: input.userId,
              teamId: input.teamId,
            },
          },
        })
        .then((member) => {
          if (!member) return null;
          return member.role;
        });
    }),
});
