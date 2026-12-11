import {
  adminProcedure,
  assertResourceRole,
  createTRPCRouter,
  protectedProcedure,
} from "~/server/api/trpc";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { FieldType } from "@prisma/client";

export const templateFieldRouter = createTRPCRouter({
  findAll: adminProcedure.query(async ({ ctx }) => {
    return ctx.db.templateField.findMany();
  }),

  updateOrder: protectedProcedure
    .input(
      z.object({
        templateId: z.number(),
        fields: z.array(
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
      const ids = input.fields.map((item) => item.id);
      const owned = await ctx.db.templateField.count({
        where: { id: { in: ids }, templateId: input.templateId },
      });
      if (owned !== new Set(ids).size) {
        throw new TRPCError({ code: "FORBIDDEN" });
      }

      let order = 1;

      for (const field of input.fields) {
        await ctx.db.templateField.update({
          where: { id: field.id },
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
        label: z.string(),
        placeHolder: z.string().nullable(),
        fieldType: z.nativeEnum(FieldType),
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

  delete: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "templateField", input.id, "ADMINISTRATOR");
      return ctx.db.templateField.delete({ where: { id: input.id } });
    }),
});
