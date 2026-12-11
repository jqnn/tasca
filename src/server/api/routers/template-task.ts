import {
  adminProcedure,
  assertResourceRole,
  createTRPCRouter,
  protectedProcedure,
} from "~/server/api/trpc";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

export const templateTaskRouter = createTRPCRouter({
  findAll: adminProcedure.query(async ({ ctx }) => {
    return ctx.db.templateTask.findMany();
  }),

  updateOrder: protectedProcedure
    .input(
      z.object({
        templateId: z.number(),
        tasks: z.array(
          z.object({
            id: z.number(),
            order: z.number(),
          }),
        ),
      }),
    )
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
      if (owned !== new Set(ids).size) {
        throw new TRPCError({ code: "FORBIDDEN" });
      }

      let order = 1;

      for (const task of input.tasks) {
        await ctx.db.templateTask.update({
          where: { id: task.id },
          data: {
            order: order,
          },
        });
        order++;
      }
    }),

  create: protectedProcedure
    .input(
      z.object({
        task: z.string(),
        description: z.string(),
        order: z.number(),
        templateId: z.number(),
      }),
    )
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

  delete: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "templateTask", input.id, "ADMINISTRATOR");
      return ctx.db.templateTask.delete({ where: { id: input.id } });
    }),
});
