import { TRPCError } from "@trpc/server";
import {
  adminProcedure,
  assertResourceRole,
  createTRPCRouter,
  protectedProcedure,
} from "~/server/api/trpc";
import {
  createTemplateFieldInput,
  idInput,
  updateTemplateFieldOrderInput,
} from "~/lib/validators";

export const templateFieldRouter = createTRPCRouter({
  findAll: adminProcedure.query(async ({ ctx }) => {
    return ctx.db.templateField.findMany();
  }),

  updateOrder: protectedProcedure
    .input(updateTemplateFieldOrderInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(
        ctx,
        "template",
        input.templateId,
        "ADMINISTRATOR",
      );
      const ids = input.fields.map((item) => item.id);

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

  create: protectedProcedure
    .input(createTemplateFieldInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(
        ctx,
        "template",
        input.templateId,
        "ADMINISTRATOR",
      );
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

  delete: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await assertResourceRole(ctx, "templateField", input.id, "ADMINISTRATOR");
    return ctx.db.templateField.delete({ where: { id: input.id } });
  }),
});
