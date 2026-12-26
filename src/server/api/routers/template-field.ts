import { TRPCError } from "@trpc/server";
import { Prisma } from "@prisma/client";
import {
  assertResourceRole,
  createTRPCRouter,
  protectedProcedure,
} from "~/server/api/trpc";
import {
  createTemplateFieldInput,
  idInput,
  updateTemplateFieldInput,
  updateTemplateFieldOrderInput,
} from "~/lib/validators";
import { stringList } from "~/lib/process-fields";
import { bumpTemplateVersion } from "~/server/processes";

/** The `options` column of a field of `fieldType`. */
function optionsData(input: { fieldType: string; options?: string[] | null }) {
  return input.fieldType === "SELECT" && input.options?.length
    ? input.options
    : Prisma.DbNull;
}

/** The columns that hold what new processes do with the field. */
function startData(input: { required: boolean; defaultValue: string | null }) {
  return {
    required: input.required,
    defaultValue: input.defaultValue?.trim() ? input.defaultValue : null,
  };
}

export const templateFieldRouter = createTRPCRouter({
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

      await ctx.db.$transaction([
        ...ids.map((id, index) =>
          ctx.db.templateField.update({
            where: { id, templateId: input.templateId },
            data: { order: index + 1 },
          }),
        ),
        ctx.db.template.update({
          where: { id: input.templateId },
          data: { version: { increment: 1 } },
        }),
      ]);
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
      return ctx.db.$transaction(async (tx) => {
        const field = await tx.templateField.create({
          data: {
            label: input.label,
            placeHolder: input.placeHolder,
            fieldType: input.fieldType,
            options: optionsData(input),
            ...startData(input),
            order: input.order,
            templateId: input.templateId,
          },
        });
        await bumpTemplateVersion(tx, input.templateId);
        return field;
      });
    }),

  /**
   * Changes a field. Conditions of steps on this field keep only the values
   * that are still choices; without any (or if the field is no longer a
   * choice field) the condition is removed.
   */
  update: protectedProcedure
    .input(updateTemplateFieldInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "templateField", input.id, "ADMINISTRATOR");
      return ctx.db.$transaction(async (tx) => {
        const field = await tx.templateField.update({
          where: { id: input.id },
          data: {
            label: input.label,
            placeHolder: input.placeHolder,
            fieldType: input.fieldType,
            options: optionsData(input),
            ...startData(input),
          },
        });

        const options =
          input.fieldType === "SELECT" ? (input.options ?? []) : [];
        const dependent = await tx.templateTask.findMany({
          where: { conditionFieldId: input.id },
          select: { id: true, conditionValues: true },
        });
        for (const task of dependent) {
          const values = stringList(task.conditionValues).filter((value) =>
            options.includes(value),
          );
          await tx.templateTask.update({
            where: { id: task.id },
            data:
              values.length > 0
                ? { conditionValues: values }
                : { conditionFieldId: null, conditionValues: Prisma.DbNull },
          });
        }

        await bumpTemplateVersion(tx, field.templateId);
        return field;
      });
    }),

  delete: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await assertResourceRole(ctx, "templateField", input.id, "ADMINISTRATOR");
    // processes keep their copy of the field; conditions on it are removed
    return ctx.db.$transaction(async (tx) => {
      await tx.templateTask.updateMany({
        where: { conditionFieldId: input.id },
        data: { conditionFieldId: null, conditionValues: Prisma.DbNull },
      });
      const field = await tx.templateField.delete({ where: { id: input.id } });
      await bumpTemplateVersion(tx, field.templateId);
      return field;
    });
  }),
});
