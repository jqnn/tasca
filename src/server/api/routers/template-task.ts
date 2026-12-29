import { TRPCError } from "@trpc/server";
import { Prisma } from "@prisma/client";
import {
  assertResourceRole,
  assertTeamMemberUser,
  createTRPCRouter,
  protectedProcedure,
} from "~/server/api/trpc";
import {
  createTemplateTaskInput,
  idInput,
  type StepCondition,
  updateTemplateTaskInput,
  updateTemplateTaskOrderInput,
} from "~/lib/validators";
import { stringList } from "~/lib/process-fields";
import { bumpTemplateVersion } from "~/server/processes";

type Tx = Prisma.TransactionClient;

/**
 * The condition columns of a step. A condition has to name a choice field
 * of the same template and only values that are among its choices.
 */
async function conditionData(
  tx: Tx,
  templateId: number,
  condition: StepCondition | undefined,
) {
  if (!condition) {
    return { conditionFieldId: null, conditionValues: Prisma.DbNull };
  }
  const field = await tx.templateField.findUnique({
    where: { id: condition.fieldId },
    select: { templateId: true, fieldType: true, options: true },
  });
  if (field?.templateId !== templateId || field.fieldType !== "SELECT") {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "A condition needs a choice field of the same template.",
    });
  }
  const options = stringList(field.options);
  const values = [...new Set(condition.values)];
  if (!values.every((value) => options.includes(value))) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Condition values must be choices of the field.",
    });
  }
  return { conditionFieldId: condition.fieldId, conditionValues: values };
}

export const templateTaskRouter = createTRPCRouter({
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

      await ctx.db.$transaction([
        ...ids.map((id, index) =>
          ctx.db.templateTask.update({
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
    .input(createTemplateTaskInput)
    .mutation(async ({ ctx, input }) => {
      const teamId = await assertResourceRole(
        ctx,
        "template",
        input.templateId,
        "ADMINISTRATOR",
      );
      await assertTeamMemberUser(ctx.db, input.assigneeId, teamId);
      return ctx.db.$transaction(async (tx) => {
        const task = await tx.templateTask.create({
          data: {
            task: input.task,
            description: input.description,
            order: input.order,
            templateId: input.templateId,
            assigneeId: input.assigneeId ?? null,
            dueAfterDays: input.dueAfterDays ?? null,
            ...(await conditionData(tx, input.templateId, input.condition)),
          },
        });
        await bumpTemplateVersion(tx, input.templateId);
        return task;
      });
    }),

  update: protectedProcedure
    .input(updateTemplateTaskInput)
    .mutation(async ({ ctx, input }) => {
      const teamId = await assertResourceRole(
        ctx,
        "templateTask",
        input.id,
        "ADMINISTRATOR",
      );
      const before = await ctx.db.templateTask.findUnique({
        where: { id: input.id },
        select: { assigneeId: true },
      });
      // someone who has left the team may stay: new processes ignore them
      if (input.assigneeId !== before?.assigneeId) {
        await assertTeamMemberUser(ctx.db, input.assigneeId, teamId);
      }
      return ctx.db.$transaction(async (tx) => {
        const current = await tx.templateTask.findUnique({
          where: { id: input.id },
          select: { templateId: true },
        });
        if (!current) throw new TRPCError({ code: "NOT_FOUND" });
        const task = await tx.templateTask.update({
          where: { id: input.id },
          data: {
            task: input.task,
            description: input.description,
            assigneeId: input.assigneeId,
            dueAfterDays: input.dueAfterDays,
            ...(await conditionData(tx, current.templateId, input.condition)),
          },
        });
        await bumpTemplateVersion(tx, task.templateId);
        return task;
      });
    }),

  delete: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await assertResourceRole(ctx, "templateTask", input.id, "ADMINISTRATOR");
    // processes keep their copy of the step
    return ctx.db.$transaction(async (tx) => {
      const task = await tx.templateTask.delete({ where: { id: input.id } });
      await bumpTemplateVersion(tx, task.templateId);
      return task;
    });
  }),
});
