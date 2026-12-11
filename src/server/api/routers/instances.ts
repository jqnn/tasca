import { TRPCError } from "@trpc/server";
import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";
import { InstanceStatus } from "@prisma/client";
import {
  createInstanceInput,
  findInstancesInput,
  idInput,
  idString,
  isInstanceComplete,
  updateInstanceStateInput,
  updateInstanceTaskStateInput,
  updateInstanceValueInput,
  updateSignatureInput,
} from "~/lib/validators";

function assertOpen(instance: { status: InstanceStatus } | null | undefined) {
  if (!instance) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }
  if (instance.status === InstanceStatus.COMPLETED) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "The process is already completed.",
    });
  }
}

/** Selects the parent process' status of a field, task or signature. */
const instanceStatusSelect = {
  instance: { select: { status: true } },
} as const;

export const instanceRouter = createTRPCRouter({
  findAll: publicProcedure
    .input(findInstancesInput)
    .query(async ({ ctx, input }) => {
      const { teamId } = input;

      const where = input.completed
        ? { teamId }
        : { AND: [{ teamId }, { status: "OPEN" as const }] };

      const instances = await ctx.db.instanceTemplate.findMany({
        where,
        take: input.limit + 1,
        cursor: input.cursor ? { id: input.cursor } : undefined,
        skip: input.cursor ? 1 : 0,
        orderBy: { id: "asc" },
        include: {
          template: { select: { id: true, name: true } },
          createdBy: true,
          InstanceField: {
            select: {
              id: true,
              value: true,
              field: { select: { label: true, order: true } },
            },
          },
          InstanceTask: { select: { id: true, status: true } },
        },
      });

      let nextCursor: typeof input.cursor | null = null;
      if (instances.length > input.limit) {
        nextCursor = instances.pop()!.id;
      }

      return {
        instances,
        nextCursor,
      };
    }),

  find: publicProcedure.input(idInput).query(async ({ ctx, input }) => {
    return ctx.db.instanceTemplate.findUnique({
      where: { id: input.id },
      include: {
        template: true,
        Signature: true,
        InstanceField: {
          include: {
            field: true,
          },
        },
        InstanceTask: {
          include: {
            task: true,
          },
        },
      },
    });
  }),

  create: publicProcedure
    .input(createInstanceInput.extend({ userId: idString }))
    .mutation(async ({ ctx, input }) => {
      return ctx.db.$transaction(async (tx) => {
        const template = await tx.template.findUnique({
          where: { id: input.templateId },
          include: {
            TemplateField: { select: { id: true } },
            TemplateTask: { select: { id: true } },
          },
        });

        // The template must exist and belong to the team the process is
        // created in.
        if (!template || template.teamId !== input.teamId) return null;

        const instance = await tx.instanceTemplate.create({
          data: {
            teamId: input.teamId,
            templateId: input.templateId,
            createdById: Number(input.userId),
          },
        });

        if (template.TemplateField.length > 0) {
          await tx.instanceField.createMany({
            data: template.TemplateField.map((field) => ({
              fieldId: field.id,
              instanceId: instance.id,
            })),
          });
        }

        if (template.TemplateTask.length > 0) {
          await tx.instanceTask.createMany({
            data: template.TemplateTask.map((task) => ({
              taskId: task.id,
              instanceId: instance.id,
            })),
          });
        }

        if (template.needsSignature) {
          await tx.signature.create({
            data: {
              instanceId: instance.id,
            },
          });
        }

        return instance;
      });
    }),

  updateInstanceState: publicProcedure
    .input(updateInstanceStateInput)
    .mutation(async ({ ctx, input }) => {
      return ctx.db.$transaction(async (tx) => {
        const instance = await tx.instanceTemplate.findUnique({
          where: { id: input.id },
          select: {
            status: true,
            InstanceTask: { select: { status: true } },
            InstanceField: { select: { value: true } },
          },
        });

        if (!instance) {
          throw new TRPCError({ code: "NOT_FOUND" });
        }

        if (input.value === InstanceStatus.COMPLETED) {
          if (!isInstanceComplete(instance)) {
            throw new TRPCError({
              code: "PRECONDITION_FAILED",
              message:
                "All tasks must be completed and all fields filled before the process can be completed.",
            });
          }

          return tx.instanceTemplate.update({
            where: { id: input.id },
            data: {
              status: InstanceStatus.COMPLETED,
              // Keep the original timestamp when already completed.
              ...(instance.status !== InstanceStatus.COMPLETED && {
                closedAt: new Date(),
              }),
            },
          });
        }

        return tx.instanceTemplate.update({
          where: { id: input.id },
          data: { status: input.value, closedAt: null },
        });
      });
    }),

  updateValue: publicProcedure
    .input(updateInstanceValueInput)
    .mutation(async ({ ctx, input }) => {
      return ctx.db.$transaction(async (tx) => {
        const field = await tx.instanceField.findUnique({
          where: { id: input.id },
          select: instanceStatusSelect,
        });
        assertOpen(field?.instance);

        return tx.instanceField.update({
          where: { id: input.id },
          data: { value: input.value },
        });
      });
    }),

  updateState: publicProcedure
    .input(updateInstanceTaskStateInput)
    .mutation(async ({ ctx, input }) => {
      return ctx.db.$transaction(async (tx) => {
        const task = await tx.instanceTask.findUnique({
          where: { id: input.id },
          select: instanceStatusSelect,
        });
        assertOpen(task?.instance);

        return tx.instanceTask.update({
          where: { id: input.id },
          data: { status: input.value ? "COMPLETED" : "OPEN" },
        });
      });
    }),

  updateSignature: publicProcedure
    .input(updateSignatureInput)
    .mutation(async ({ ctx, input }) => {
      return ctx.db.$transaction(async (tx) => {
        const signature = await tx.signature.findUnique({
          where: { id: input.id },
          select: instanceStatusSelect,
        });
        assertOpen(signature?.instance);

        return tx.signature.update({
          where: { id: input.id },
          data: { signature: input.value },
        });
      });
    }),
});
