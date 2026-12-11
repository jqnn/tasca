import { TRPCError } from "@trpc/server";
import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";
import {
  createTeamInviteInput,
  findInvitesForUserInput,
  idInput,
} from "~/lib/validators";
import { withConflict } from "~/server/api/prisma-errors";

export const teamInvitesRouter = createTRPCRouter({
  findUsers: publicProcedure
    .input(findInvitesForUserInput)
    .query(async ({ ctx, input }) => {
      return ctx.db.teamInvite.findMany({
        where: { userId: Number(input.id) },
        include: {
          team: true,
        },
      });
    }),

  findTeams: publicProcedure.input(idInput).query(async ({ ctx, input }) => {
    return ctx.db.teamInvite.findMany({
      where: { teamId: input.id },
      include: {
        user: true,
      },
    });
  }),

  create: publicProcedure
    .input(createTeamInviteInput)
    .mutation(async ({ ctx, input }) => {
      return ctx.db.$transaction(async (tx) => {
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
    }),

  accept: publicProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    return ctx.db.$transaction(async (tx) => {
      const invite = await tx.teamInvite.findUnique({
        where: { id: input.id },
      });
      if (!invite) return null;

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
  }),

  delete: publicProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    return ctx.db.teamInvite.deleteMany({
      where: { id: input.id },
    });
  }),
});
