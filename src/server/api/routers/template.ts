import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";
import {
  createTemplateInput,
  findTemplatesInput,
  idInput,
  idString,
} from "~/lib/validators";

export const templateRouter = createTRPCRouter({
  findAll: publicProcedure
    .input(findTemplatesInput)
    .query(async ({ ctx, input }) => {
      return ctx.db.template.findMany({
        where: { teamId: input.teamId },
      });
    }),

  find: publicProcedure.input(idInput).query(async ({ ctx, input }) => {
    return ctx.db.template.findUnique({
      where: { id: input.id },
      include: {
        TemplateTask: true,
        TemplateField: true,
      },
    });
  }),

  create: publicProcedure
    .input(createTemplateInput.extend({ userId: idString }))
    .mutation(async ({ ctx, input }) => {
      return ctx.db.template.create({
        data: {
          teamId: input.teamId,
          name: input.name,
          description: input.description ?? null,
          createdById: Number(input.userId),
          needsSignature: input.signature,
        },
      });
    }),

  delete: publicProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    return ctx.db.template.delete({ where: { id: input.id } });
  }),
});
