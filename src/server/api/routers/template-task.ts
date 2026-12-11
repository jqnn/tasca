import { TRPCError } from "@trpc/server";
import {
  adminProcedure,
  assertResourceRole,
  createTRPCRouter,
  protectedProcedure,
} from "~/server/api/trpc";
import {
  createTemplateTaskInput,
  idInput,
  updateTemplateTaskOrderInput,
} from "~/lib/validators";

export const templateTaskRouter = createTRPCRouter({
  findAll: adminProcedure.query(async ({ ctx }) => {
    return ctx.db.templateTask.findMany();
  }),

  updateOrder: protectedProcedure
    .input(updateTemplateTaskOrderInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(
        ctx,
        "template",
        input.templateId,
        "ADMINISTRATOR",
      );
      const ids = input.tasks.map((item) => item.id);

      const owned = await ctx.db.templateTask.count({
        where: { id: { in: ids }, templateId: input.templateId },
      });
      if (owned !== ids.length) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "All tasks must belong to the given template.",
        });
      }

      await ctx.db.$transaction(
        ids.map((id, index) =>
          ctx.db.templateTask.update({
            where: { id, templateId: input.templateId },
            data: { order: index + 1 },
          }),
        ),
      );
    }),

  create: protectedProcedure
    .input(createTemplateTaskInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(
        ctx,
        "template",
        input.templateId,
        "ADMINISTRATOR",
      );
      return ctx.db.templateTask.create({
        data: {
          task: input.task,
          description: input.description,
          order: input.order,
          templateId: input.templateId,
        },
      });
    }),

  delete: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await assertResourceRole(ctx, "templateTask", input.id, "ADMINISTRATOR");
    return ctx.db.templateTask.delete({ where: { id: input.id } });
  }),
});
