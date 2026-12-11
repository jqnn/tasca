import { TRPCError } from "@trpc/server";
import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";
import {
  createTemplateFieldInput,
  idInput,
  updateTemplateFieldOrderInput,
} from "~/lib/validators";

export const templateFieldRouter = createTRPCRouter({
  findAll: publicProcedure.query(async ({ ctx }) => {
    return ctx.db.templateField.findMany();
  }),

  updateOrder: publicProcedure
    .input(updateTemplateFieldOrderInput)
    .mutation(async ({ ctx, input }) => {
      const ids = input.fields.map((field) => field.id);

      const owned = await ctx.db.templateField.count({
        where: { id: { in: ids }, templateId: input.templateId },
      });
      if (owned !== ids.length) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "All fields must belong to the given template.",
        });
      }

      await ctx.db.$transaction(
        ids.map((id, index) =>
          ctx.db.templateField.update({
            where: { id, templateId: input.templateId },
            data: { order: index + 1 },
          }),
        ),
      );
    }),

  create: publicProcedure
    .input(createTemplateFieldInput)
    .mutation(async ({ ctx, input }) => {
      return ctx.db.templateField.create({
        data: {
          label: input.label,
          placeHolder: input.placeHolder,
          fieldType: input.fieldType,
          order: input.order,
          templateId: input.templateId,
        },
      });
    }),

  delete: publicProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    return ctx.db.templateField.delete({ where: { id: input.id } });
  }),
});
