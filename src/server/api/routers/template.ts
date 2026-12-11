import {
  assertResourceRole,
  assertTeamRole,
  createTRPCRouter,
  protectedProcedure,
} from "~/server/api/trpc";
import { z } from "zod";

export const templateRouter = createTRPCRouter({
  findAll: protectedProcedure
    .input(z.object({ teamId: z.number() }))
    .query(async ({ ctx, input }) => {
      // members need the template list to start processes
      await assertTeamRole(ctx, input.teamId);
      return ctx.db.template.findMany({
        where: { teamId: input.teamId },
      });
    }),

  find: protectedProcedure
    .input(z.object({ id: z.number() }))
    .query(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "template", input.id, "ADMINISTRATOR");
      return ctx.db.template.findUnique({
        where: { id: input.id },
        include: {
          TemplateTask: true,
          TemplateField: true,
        },
      });
    }),

  create: protectedProcedure
    .input(
      z.object({
        teamId: z.number(),
        name: z.string(),
        description: z.string().nullable(),
        signature: z.boolean(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await assertTeamRole(ctx, input.teamId, "ADMINISTRATOR");
      return ctx.db.template.create({
        data: {
          teamId: input.teamId,
          name: input.name,
          description: input.description ?? null,
          createdById: ctx.user.id,
          needsSignature: input.signature,
        },
      });
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "template", input.id, "ADMINISTRATOR");
      return ctx.db.template.delete({ where: { id: input.id } });
    }),
});
