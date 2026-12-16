import { TRPCError } from "@trpc/server";
import {
  assertResourceRole,
  assertTeamMemberUser,
  assertTeamRole,
  createTRPCRouter,
  protectedProcedure,
  publicUserSelect,
  resolveTeamId,
} from "~/server/api/trpc";
import { InstanceStatus, type Prisma, type StepStatus } from "@prisma/client";
import {
  createInstanceInput,
  findInstancesInput,
  idInput,
  isInstanceComplete,
  isoDateToDate,
  updateInstanceDetailsInput,
  updateInstanceStateInput,
  updateInstanceTaskNoteInput,
  updateInstanceTaskStateInput,
  updateInstanceTaskStatusInput,
  updateInstanceValueInput,
  updateSignatureInput,
} from "~/lib/validators";
import { checkFieldValue } from "~/lib/process-fields";
import { actorOf, audit } from "~/server/audit";
import { notifyProcessAssigned } from "~/server/notifications";
import { emitWebhookEvent, processEventData } from "~/server/webhooks";
import {
  assertTemplateActive,
  createProcessFromTemplate,
  updateProcessToTemplate,
} from "~/server/processes";

function assertOpen<T extends { status: InstanceStatus }>(
  instance: T | null | undefined,
): asserts instance is T {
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

/** What a step needs to decide whether it applies (see `isStepVisible`). */
const stepConditionSelect = {
  conditionFieldId: true,
  conditionValues: true,
} as const;

/** What a process row in a list needs: identity, people, dates and progress. */
export const processListInclude = {
  template: { select: { id: true, name: true } },
  createdBy: { select: publicUserSelect },
  assignee: { select: publicUserSelect },
  InstanceField: {
    select: { id: true, value: true, label: true, order: true },
  },
  InstanceTask: {
    select: { id: true, status: true, ...stepConditionSelect },
  },
} as const;

/** Everything the process page (and its PDF) shows. */
export const processDetailInclude = {
  template: {
    select: { id: true, name: true, description: true, version: true },
  },
  createdBy: { select: publicUserSelect },
  assignee: { select: publicUserSelect },
  Signature: true,
  InstanceField: { orderBy: [{ order: "asc" }, { id: "asc" }] },
  InstanceTask: {
    orderBy: [{ order: "asc" }, { id: "asc" }],
    include: { completedBy: { select: publicUserSelect } },
  },
} satisfies Prisma.InstanceTemplateInclude;

/** Selects the parent process' status of a field, task or signature. */
const instanceStatusSelect = {
  instance: { select: { status: true } },
} as const;

/** Data of a step that moves to `status` (who and when it was settled). */
function stepStatusData(status: StepStatus, userId: number) {
  return status === "OPEN"
    ? { status, completedAt: null, completedById: null }
    : { status, completedAt: new Date(), completedById: userId };
}

export const instanceRouter = createTRPCRouter({
  findAll: protectedProcedure
    .input(findInstancesInput)
    .query(async ({ ctx, input }) => {
      const { teamId } = input;
      await assertTeamRole(ctx, teamId);

      const where = input.completed
        ? { teamId }
        : { AND: [{ teamId }, { status: "OPEN" as const }] };

      const instances = await ctx.db.instanceTemplate.findMany({
        where,
        take: input.limit + 1,
        // `nextCursor` is the id of the first row of the next page, so the
        // cursor row itself is included (no `skip`)
        cursor: input.cursor ? { id: input.cursor } : undefined,
        orderBy: { id: "asc" },
        include: processListInclude,
      });

      let nextCursor: typeof input.cursor | null = null;
      if (instances.length > input.limit) {
        nextCursor = instances.pop()?.id ?? null;
      }

      return {
        instances,
        nextCursor,
      };
    }),

  find: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    await assertResourceRole(ctx, "instance", input.id);
    return ctx.db.instanceTemplate.findUnique({
      where: { id: input.id },
      include: processDetailInclude,
    });
  }),

  create: protectedProcedure
    .input(createInstanceInput)
    .mutation(async ({ ctx, input }) => {
      await assertTeamRole(ctx, input.teamId);
      // the template has to belong to the team the process is created in
      if (
        (await resolveTeamId(ctx.db, "template", input.templateId)) !==
        input.teamId
      ) {
        throw new TRPCError({ code: "FORBIDDEN" });
      }
      await assertTemplateActive(ctx.db, input.templateId);
      await assertTeamMemberUser(ctx.db, input.assigneeId, input.teamId);

      const result = await ctx.db.$transaction((tx) =>
        // re-checks the template's team inside the transaction in case the
        // template was deactivated or deleted concurrently
        createProcessFromTemplate(tx, {
          templateId: input.templateId,
          teamId: input.teamId,
          createdById: ctx.user.id,
          assigneeId: input.assigneeId ?? null,
          dueDate: input.dueDate ? isoDateToDate(input.dueDate) : null,
        }),
      );
      const created = result?.instance ?? null;
      if (created) {
        await audit(ctx.db, {
          action: "PROCESS_CREATED",
          actor: actorOf(ctx),
          target: { id: created.id, name: result?.templateName ?? null },
          team: { id: created.teamId },
        });
        if (created.assigneeId !== null) {
          void notifyProcessAssigned(ctx.db, {
            instanceId: created.id,
            actorId: ctx.user.id,
          });
        }
        emitWebhookEvent(ctx.db, "process.created", {
          teamId: created.teamId,
          actorId: ctx.user.id,
          data: processEventData({
            ...created,
            template: { name: result?.templateName ?? "" },
          }),
        });
      }
      return created;
    }),

  /** Changes the assignee or the due date of an open process. */
  updateDetails: protectedProcedure
    .input(updateInstanceDetailsInput)
    .mutation(async ({ ctx, input }) => {
      const teamId = await assertResourceRole(ctx, "instance", input.id);
      await assertTeamMemberUser(ctx.db, input.assigneeId, teamId);
      const { updated, previousAssigneeId } = await ctx.db.$transaction(
        async (tx) => {
          const instance = await tx.instanceTemplate.findUnique({
            where: { id: input.id },
            select: { status: true, assigneeId: true },
          });
          assertOpen(instance);
          const updated = await tx.instanceTemplate.update({
            where: { id: input.id },
            data: {
              ...(input.assigneeId !== undefined && {
                assigneeId: input.assigneeId,
              }),
              ...(input.dueDate !== undefined && {
                dueDate: input.dueDate ? isoDateToDate(input.dueDate) : null,
              }),
            },
          });
          return { updated, previousAssigneeId: instance.assigneeId };
        },
      );
      if (
        updated.assigneeId !== null &&
        updated.assigneeId !== previousAssigneeId
      ) {
        void notifyProcessAssigned(ctx.db, {
          instanceId: updated.id,
          actorId: ctx.user.id,
        });
      }
      return updated;
    }),

  updateInstanceState: protectedProcedure
    .input(updateInstanceStateInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "instance", input.id);
      // filled inside the transaction, read for the audit entry afterwards
      const previous: {
        current: {
          status: InstanceStatus;
          teamId: number;
          name: string;
        } | null;
      } = { current: null };
      const updated = await ctx.db.$transaction(async (tx) => {
        const instance = await tx.instanceTemplate.findUnique({
          where: { id: input.id },
          select: {
            status: true,
            teamId: true,
            template: { select: { name: true } },
            InstanceTask: {
              select: { status: true, ...stepConditionSelect },
            },
            InstanceField: { select: { id: true, value: true } },
          },
        });

        if (!instance) {
          throw new TRPCError({ code: "NOT_FOUND" });
        }
        previous.current = {
          status: instance.status,
          teamId: instance.teamId,
          name: instance.template?.name ?? "",
        };

        if (input.value === InstanceStatus.COMPLETED) {
          if (!isInstanceComplete(instance)) {
            throw new TRPCError({
              code: "PRECONDITION_FAILED",
              message:
                "All steps must be completed (or marked as not applicable) and all fields filled before the process can be completed.",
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
      const before = previous.current;
      if (before && before.status !== updated.status) {
        const completed = updated.status === InstanceStatus.COMPLETED;
        await audit(ctx.db, {
          action: completed ? "PROCESS_COMPLETED" : "PROCESS_REOPENED",
          actor: actorOf(ctx),
          target: { id: updated.id, name: before.name || null },
          team: { id: before.teamId },
        });
        emitWebhookEvent(
          ctx.db,
          completed ? "process.completed" : "process.reopened",
          {
            teamId: before.teamId,
            actorId: ctx.user.id,
            data: processEventData({
              ...updated,
              template: { name: before.name },
            }),
          },
        );
      }
      return updated;
    }),

  /**
   * Brings an open process up to the current state of its template (see
   * `updateProcessToTemplate`).
   */
  updateToTemplate: protectedProcedure
    .input(idInput)
    .mutation(async ({ ctx, input }) => {
      const teamId = await assertResourceRole(ctx, "instance", input.id);
      const result = await ctx.db.$transaction(async (tx) => {
        const instance = await tx.instanceTemplate.findUnique({
          where: { id: input.id },
          select: { status: true },
        });
        assertOpen(instance);
        return updateProcessToTemplate(tx, input.id);
      });
      if (!result) throw new TRPCError({ code: "NOT_FOUND" });
      await audit(ctx.db, {
        action: "PROCESS_UPDATED_TO_TEMPLATE",
        actor: actorOf(ctx),
        target: { id: input.id, name: result.templateName },
        team: { id: teamId },
        details: { added: result.added, removed: result.removed },
      });
      return result;
    }),

  updateValue: protectedProcedure
    .input(updateInstanceValueInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "instanceField", input.id);
      return ctx.db.$transaction(async (tx) => {
        const field = await tx.instanceField.findUnique({
          where: { id: input.id },
          select: { ...instanceStatusSelect, fieldType: true, options: true },
        });
        assertOpen(field?.instance);
        const problem = checkFieldValue(field, input.value);
        if (problem) {
          throw new TRPCError({ code: "BAD_REQUEST", message: problem });
        }

        return tx.instanceField.update({
          where: { id: input.id },
          data: { value: input.value },
        });
      });
    }),

  /** Ticks a step off or reopens it. */
  updateState: protectedProcedure
    .input(updateInstanceTaskStateInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "instanceTask", input.id);
      return ctx.db.$transaction(async (tx) => {
        const task = await tx.instanceTask.findUnique({
          where: { id: input.id },
          select: instanceStatusSelect,
        });
        assertOpen(task?.instance);

        return tx.instanceTask.update({
          where: { id: input.id },
          data: stepStatusData(input.value ? "COMPLETED" : "OPEN", ctx.user.id),
        });
      });
    }),

  /** Sets a step to open, completed or not applicable. */
  updateStepStatus: protectedProcedure
    .input(updateInstanceTaskStatusInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "instanceTask", input.id);
      return ctx.db.$transaction(async (tx) => {
        const task = await tx.instanceTask.findUnique({
          where: { id: input.id },
          select: { ...instanceStatusSelect, status: true },
        });
        assertOpen(task?.instance);
        // keeps who settled the step when nothing changes
        if (task.status === input.status) {
          return tx.instanceTask.findUniqueOrThrow({ where: { id: input.id } });
        }

        return tx.instanceTask.update({
          where: { id: input.id },
          data: stepStatusData(input.status, ctx.user.id),
        });
      });
    }),

  updateStepNote: protectedProcedure
    .input(updateInstanceTaskNoteInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "instanceTask", input.id);
      return ctx.db.$transaction(async (tx) => {
        const task = await tx.instanceTask.findUnique({
          where: { id: input.id },
          select: instanceStatusSelect,
        });
        assertOpen(task?.instance);

        return tx.instanceTask.update({
          where: { id: input.id },
          data: { note: input.note.trim() === "" ? null : input.note },
        });
      });
    }),

  updateSignature: protectedProcedure
    .input(updateSignatureInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "signature", input.id);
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
