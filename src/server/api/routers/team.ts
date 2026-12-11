import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";
import {
  createTeamInput,
  findTeamsForUserInput,
  idInput,
  idString,
} from "~/lib/validators";

export const teamRouter = createTRPCRouter({
  findAll: publicProcedure
    .input(findTeamsForUserInput)
    .query(async ({ ctx, input }) => {
      return ctx.db.teamMember.findMany({
        where: { userId: Number(input.id) },
        include: {
          team: {
            include: {
              createdBy: true,
              TeamMember: true,
            },
          },
        },
      });
    }),

  find: publicProcedure.input(idInput).query(async ({ ctx, input }) => {
    return ctx.db.team.findUnique({
      where: { id: input.id },
      include: {
        createdBy: true,
        TeamMember: true,
      },
    });
  }),

  create: publicProcedure
    .input(createTeamInput.extend({ userId: idString }))
    .mutation(async ({ ctx, input }) => {
      const createdById = Number(input.userId);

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

  delete: publicProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    return ctx.db.team.delete({ where: { id: input.id } });
  }),
});
