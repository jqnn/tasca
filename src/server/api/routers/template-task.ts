import { TRPCError } from "@trpc/server";
import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";
import {
  createTemplateTaskInput,
  idInput,
  updateTemplateTaskOrderInput,
} from "~/lib/validators";

export const templateTaskRouter = createTRPCRouter({
  findAll: publicProcedure.query(async ({ ctx }) => {
    return ctx.db.templateTask.findMany();
  }),

  updateOrder: publicProcedure
    .input(updateTemplateTaskOrderInput)
    .mutation(async ({ ctx, input }) => {
      const ids = input.tasks.map((task) => task.id);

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

  create: publicProcedure
    .input(createTemplateTaskInput)
    .mutation(async ({ ctx, input }) => {
      return ctx.db.templateTask.create({
        data: {
          task: input.task,
          description: input.description,
          order: input.order,
          templateId: input.templateId,
        },
      });
    }),

  delete: publicProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    return ctx.db.templateTask.delete({ where: { id: input.id } });
  }),
});
