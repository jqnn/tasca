import {
  assertResourceRole,
  assertTeamRole,
  createTRPCRouter,
  protectedProcedure,
  publicUserSelect,
} from "~/server/api/trpc";
import {
  createTemplateInput,
  findTemplatesInput,
  idInput,
} from "~/lib/validators";

export const templateRouter = createTRPCRouter({
  findAll: protectedProcedure
    .input(findTemplatesInput)
    .query(async ({ ctx, input }) => {
      // members need the template list to start processes
      await assertTeamRole(ctx, input.teamId);
      return ctx.db.template.findMany({
        where: { teamId: input.teamId },
        include: {
          createdBy: {
            select: publicUserSelect,
          },
        },
      });
    }),

  find: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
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
    .input(createTemplateInput)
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

  delete: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await assertResourceRole(ctx, "template", input.id, "ADMINISTRATOR");
    return ctx.db.template.delete({ where: { id: input.id } });
  }),
});
