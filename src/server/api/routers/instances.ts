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
import { type Prisma, ProcessStatus, type StepStatus } from "@prisma/client";
import {
  createInstanceInput,
  findInstancesInput,
  findTemplatesInput,
  idInput,
  isoDateToDate,
  PROCESS_EXPORT_MAX,
  processFilter,
  processHistoryInput,
  updateInstanceDetailsInput,
  type UpdateInstanceDetailsInput,
  updateInstanceInput,
  updateInstanceStateInput,
  type UpdateInstanceStateInput,
  updateInstanceTaskNoteInput,
  updateInstanceTaskStateInput,
  updateInstanceTaskStatusInput,
  updateInstanceValueInput,
  updateSignatureInput,
} from "~/lib/validators";
import {
  checkFieldValue,
  completionGaps,
  isProcessComplete,
  isStepVisible,
  processProgress,
} from "~/lib/process-fields";
import type { WebhookEvent } from "~/lib/webhooks";
import type { AuditAction } from "~/lib/audit";
import { actorOf, audit } from "~/server/audit";
import {
  notifyProcessAssigned,
  notifyStepsAssigned,
} from "~/server/notifications";
import { emitWebhookEvent, processEventData } from "~/server/webhooks";
import {
  assertTemplateActive,
  assertTemplateFieldValues,
  createProcessFromTemplate,
  updateProcessToTemplate,
} from "~/server/processes";
import { processWhere } from "~/server/process-filter";
import {
  historyDay,
  historyName,
  recordProcessEvent,
} from "~/server/process-history";

type Tx = Prisma.TransactionClient;
type Ctx = Parameters<typeof assertResourceRole>[0];

function assertOpen<T extends { status: ProcessStatus }>(
  instance: T | null | undefined,
): asserts instance is T {
  if (!instance) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }
  if (instance.status !== ProcessStatus.OPEN) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message:
        instance.status === ProcessStatus.CANCELLED
          ? "The process has been cancelled."
          : "The process is already completed.",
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
const processDetailInclude = {
  template: {
    select: { id: true, name: true, description: true, version: true },
  },
  createdBy: { select: publicUserSelect },
  assignee: { select: publicUserSelect },
  closedBy: { select: publicUserSelect },
  Signature: { include: { signedBy: { select: publicUserSelect } } },
  InstanceField: { orderBy: [{ order: "asc" }, { id: "asc" }] },
  InstanceTask: {
    orderBy: [{ order: "asc" }, { id: "asc" }],
    include: {
      completedBy: { select: publicUserSelect },
      assignee: { select: publicUserSelect },
    },
  },
} satisfies Prisma.InstanceTemplateInclude;

/** Selects the parent process' id and status of a field, step or signature. */
const parentSelect = {
  instanceId: true,
  instance: { select: { status: true } },
} as const;

/** Assignee and due date before a change, for the history. */
const detailsSelect = {
  assigneeId: true,
  assignee: { select: publicUserSelect },
  dueDate: true,
} as const;

function detailsData(input: UpdateInstanceDetailsInput) {
  return {
    ...(input.assigneeId !== undefined && { assigneeId: input.assigneeId }),
    ...(input.dueDate !== undefined && {
      dueDate: input.dueDate ? isoDateToDate(input.dueDate) : null,
    }),
  };
}

type Details = {
  assigneeId: number | null;
  assignee: { userName: string; displayName: string | null } | null;
  dueDate: Date | null;
};

/** Records a new assignee or due date of a process or, with `step`, of a step. */
async function recordDetails(
  tx: Tx,
  entry: {
    instanceId: number;
    userId: number;
    step?: { id: number; name: string };
  },
  before: Details,
  after: Details,
) {
  const { step, ...process } = entry;
  await recordProcessEvent(tx, {
    ...process,
    type: step ? "STEP_ASSIGNEE_CHANGED" : "ASSIGNEE_CHANGED",
    target: step,
    oldValue: historyName(before.assignee),
    newValue: historyName(after.assignee),
  });
  await recordProcessEvent(tx, {
    ...process,
    type: step ? "STEP_DUE_DATE_CHANGED" : "DUE_DATE_CHANGED",
    target: step,
    oldValue: historyDay(before.dueDate),
    newValue: historyDay(after.dueDate),
  });
}

const STEP_EVENTS = {
  OPEN: "STEP_REOPENED",
  COMPLETED: "STEP_COMPLETED",
  SKIPPED: "STEP_SKIPPED",
} as const satisfies Record<StepStatus, string>;

/** Moves a step to `status` and stores who settled it, and when. */
async function setStepStatus(ctx: Ctx, id: number, status: StepStatus) {
  await assertResourceRole(ctx, "instanceTask", id);
  return ctx.db.$transaction(async (tx) => {
    const step = await tx.instanceTask.findUnique({
      where: { id },
      select: { ...parentSelect, title: true, status: true },
    });
    assertOpen(step?.instance);
    // keeps who settled the step when nothing changes
    if (step.status === status) {
      return tx.instanceTask.findUniqueOrThrow({ where: { id } });
    }

    const updated = await tx.instanceTask.update({
      where: { id },
      data:
        status === "OPEN"
          ? { status, completedAt: null, completedById: null }
          : { status, completedAt: new Date(), completedById: ctx.user.id },
    });
    await recordProcessEvent(tx, {
      instanceId: step.instanceId,
      userId: ctx.user.id,
      type: STEP_EVENTS[status],
      target: { id, name: step.title },
    });
    return updated;
  });
}

/** What a process that moved to a status is reported as. */
const STATUS_EVENTS = {
  OPEN: {
    history: "REOPENED",
    audit: "PROCESS_REOPENED",
    webhook: "process.reopened",
  },
  COMPLETED: {
    history: "COMPLETED",
    audit: "PROCESS_COMPLETED",
    webhook: "process.completed",
  },
  CANCELLED: {
    history: "CANCELLED",
    audit: "PROCESS_CANCELLED",
    webhook: "process.cancelled",
  },
} as const satisfies Record<
  ProcessStatus,
  {
    history: string;
    audit: AuditAction;
    webhook: Exclude<WebhookEvent, "ping">;
  }
>;

/** Sets the assignee or the due date of an open process, with its history. */
async function changeDetails(
  ctx: Ctx,
  tx: Tx,
  input: UpdateInstanceDetailsInput,
) {
  const previous = await tx.instanceTemplate.findUnique({
    where: { id: input.id },
    select: { status: true, ...detailsSelect },
  });
  assertOpen(previous);
  const updated = await tx.instanceTemplate.update({
    where: { id: input.id },
    data: detailsData(input),
    include: { assignee: { select: publicUserSelect } },
  });
  await recordDetails(
    tx,
    { instanceId: input.id, userId: ctx.user.id },
    previous,
    updated,
  );
  return { updated, previous };
}

/** Tells a new assignee about the process, once `changeDetails` is saved. */
function reportDetails(
  ctx: Ctx,
  { updated, previous }: Awaited<ReturnType<typeof changeDetails>>,
) {
  if (
    updated.assigneeId !== null &&
    updated.assigneeId !== previous.assigneeId
  ) {
    void notifyProcessAssigned(ctx.db, {
      instanceId: updated.id,
      actorId: ctx.user.id,
    });
  }
}

/**
 * Moves a process to a status, with its history. Only an open process can be
 * completed (once it is complete) or cancelled.
 */
async function changeStatus(ctx: Ctx, tx: Tx, input: UpdateInstanceStateInput) {
  const instance = await tx.instanceTemplate.findUnique({
    where: { id: input.id },
    select: {
      status: true,
      InstanceTask: {
        select: { status: true, ...stepConditionSelect },
      },
      InstanceField: {
        select: { id: true, value: true, required: true },
      },
    },
  });
  if (!instance) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  const include = { template: { select: { name: true } } } as const;
  // keeps when and by whom it was closed when nothing changes
  if (
    input.value === instance.status &&
    input.value !== ProcessStatus.CANCELLED
  ) {
    const current = await tx.instanceTemplate.findUniqueOrThrow({
      where: { id: input.id },
      include,
    });
    return { updated: current, changed: false };
  }
  if (input.value !== ProcessStatus.OPEN) assertOpen(instance);

  if (input.value === ProcessStatus.COMPLETED) {
    // counted: the signature itself can be large
    const unsigned = await tx.signature.count({
      where: { instanceId: input.id, signature: null },
    });
    if (!isProcessComplete(completionGaps(instance, unsigned > 0))) {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message:
          "All steps must be completed (or marked as not applicable), all required fields filled and a required signature given before the process can be completed.",
      });
    }
  }

  const closed = input.value !== ProcessStatus.OPEN;
  const updated = await tx.instanceTemplate.update({
    where: { id: input.id },
    data: {
      status: input.value,
      closedAt: closed ? new Date() : null,
      closedById: closed ? ctx.user.id : null,
      cancelReason:
        input.value === ProcessStatus.CANCELLED ? input.reason : null,
    },
    include,
  });
  await recordProcessEvent(tx, {
    instanceId: input.id,
    userId: ctx.user.id,
    type: STATUS_EVENTS[input.value].history,
    newValue: updated.cancelReason,
  });
  return { updated, changed: true };
}

/** Audits a status change and sends its webhook, once `changeStatus` is saved. */
async function reportStatus(
  ctx: Ctx & Parameters<typeof actorOf>[0],
  status: ProcessStatus,
  { updated, changed }: Awaited<ReturnType<typeof changeStatus>>,
) {
  if (!changed) return;
  const event = STATUS_EVENTS[status];
  await audit(ctx.db, {
    action: event.audit,
    actor: actorOf(ctx),
    target: { id: updated.id, name: updated.template.name },
    team: { id: updated.teamId },
  });
  emitWebhookEvent(ctx.db, event.webhook, {
    teamId: updated.teamId,
    actorId: ctx.user.id,
    data: processEventData(updated),
  });
}

export const instanceRouter = createTRPCRouter({
  /** Processes of a team that match the filter, a page at a time. */
  findAll: protectedProcedure
    .input(findInstancesInput)
    .query(async ({ ctx, input }) => {
      await assertTeamRole(ctx, input.teamId);

      const instances = await ctx.db.instanceTemplate.findMany({
        where: processWhere(input),
        take: input.limit + 1,
        // `nextCursor` is the id of the first row of the next page, so the
        // cursor row itself is included (no `skip`)
        cursor: input.cursor ? { id: input.cursor } : undefined,
        orderBy: { id: input.order },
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

  /** Templates and people to filter a team's processes by. */
  filters: protectedProcedure
    .input(findTemplatesInput.pick({ teamId: true }))
    .query(async ({ ctx, input }) => {
      const { teamId } = input;
      await assertTeamRole(ctx, teamId);
      const [templates, assigned] = await Promise.all([
        ctx.db.template.findMany({
          // a deactivated template still has its processes
          where: { teamId },
          select: { id: true, name: true, active: true },
          orderBy: [{ name: "asc" }, { id: "asc" }],
        }),
        ctx.db.instanceTemplate.groupBy({
          by: ["assigneeId"],
          where: { teamId, assigneeId: { not: null } },
        }),
      ]);
      const people = await ctx.db.user.findMany({
        where: {
          OR: [
            { TeamMember: { some: { teamId } } },
            // people who have left the team since
            { id: { in: assigned.flatMap((row) => row.assigneeId ?? []) } },
          ],
        },
        select: publicUserSelect,
        orderBy: { userName: "asc" },
      });
      return { templates, people };
    }),

  /**
   * All processes that match the filter, for the CSV export, oldest first.
   * `truncated` tells that there were more than {@link PROCESS_EXPORT_MAX}.
   */
  export: protectedProcedure
    .input(processFilter)
    .query(async ({ ctx, input }) => {
      await assertTeamRole(ctx, input.teamId);
      const processes = await ctx.db.instanceTemplate.findMany({
        where: processWhere(input),
        orderBy: { id: "asc" },
        take: PROCESS_EXPORT_MAX + 1,
        select: {
          id: true,
          status: true,
          createdAt: true,
          closedAt: true,
          cancelReason: true,
          dueDate: true,
          template: { select: { id: true, name: true } },
          createdBy: { select: publicUserSelect },
          assignee: { select: publicUserSelect },
          closedBy: { select: publicUserSelect },
          Signature: { select: { signerName: true, signedAt: true } },
          InstanceField: {
            select: { id: true, label: true, value: true, fieldType: true },
            orderBy: [{ order: "asc" }, { id: "asc" }],
          },
          InstanceTask: { select: { status: true, ...stepConditionSelect } },
        },
      });
      return {
        processes: processes
          .slice(0, PROCESS_EXPORT_MAX)
          .map(({ InstanceTask, ...process }) => ({
            ...process,
            progress: processProgress({
              InstanceTask,
              InstanceField: process.InstanceField,
            }),
          })),
        truncated: processes.length > PROCESS_EXPORT_MAX,
      };
    }),

  find: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    await assertResourceRole(ctx, "instance", input.id);
    const process = await ctx.db.instanceTemplate.findUnique({
      where: { id: input.id },
      include: processDetailInclude,
    });
    if (!process) return null;

    const signedAt = process.Signature?.signedAt;
    const change = signedAt
      ? await ctx.db.processEvent.findFirst({
          where: {
            instanceId: process.id,
            type: { in: ["FIELD_CHANGED", "FIELD_REMOVED"] },
            createdAt: { gt: signedAt },
          },
          orderBy: { id: "desc" },
          select: { createdAt: true },
        })
      : null;
    return {
      ...process,
      /** Last change of a value after the process was signed. */
      changedAfterSigning: change?.createdAt ?? null,
    };
  }),

  /** What happened to a process, newest first, a page at a time. */
  history: protectedProcedure
    .input(processHistoryInput)
    .query(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "instance", input.id);
      const events = await ctx.db.processEvent.findMany({
        where: {
          instanceId: input.id,
          ...(input.cursor && { id: { lt: input.cursor } }),
        },
        orderBy: { id: "desc" },
        take: input.limit + 1,
        select: {
          id: true,
          createdAt: true,
          type: true,
          targetId: true,
          targetName: true,
          oldValue: true,
          newValue: true,
          user: { select: publicUserSelect },
        },
      });
      const more = events.length > input.limit;
      if (more) events.pop();
      return { events, nextCursor: more ? (events.at(-1)?.id ?? null) : null };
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
      await assertTemplateFieldValues(ctx.db, input.templateId, input.values);

      const result = await ctx.db.$transaction((tx) =>
        // re-checks the template's team inside the transaction in case the
        // template was deactivated or deleted concurrently
        createProcessFromTemplate(tx, {
          templateId: input.templateId,
          teamId: input.teamId,
          createdById: ctx.user.id,
          assigneeId: input.assigneeId ?? null,
          dueDate: input.dueDate ? isoDateToDate(input.dueDate) : null,
          values: input.values,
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
        const notice = { instanceId: created.id, actorId: ctx.user.id };
        if (created.assigneeId !== null) {
          void notifyProcessAssigned(ctx.db, notice);
        }
        void notifyStepsAssigned(ctx.db, notice);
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
      const change = await ctx.db.$transaction((tx) =>
        changeDetails(ctx, tx, input),
      );
      reportDetails(ctx, change);
      return change.updated;
    }),

  /**
   * Completes a process, cancels it (with a reason) or reopens it. Only an
   * open process can be completed or cancelled.
   */
  updateInstanceState: protectedProcedure
    .input(updateInstanceStateInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "instance", input.id);
      const change = await ctx.db.$transaction((tx) =>
        changeStatus(ctx, tx, input),
      );
      await reportStatus(ctx, input.value, change);
      return change.updated;
    }),

  /**
   * Changes the status, the assignee and the due date of a process together:
   * all of it or, when one part fails, none. Assignee and due date need an
   * open process, so `status: OPEN` reopens it before they change, while
   * completing or cancelling comes after them.
   */
  update: protectedProcedure
    .input(updateInstanceInput)
    .mutation(async ({ ctx, input }) => {
      const { id, status, reason, ...details } = input;
      const teamId = await assertResourceRole(ctx, "instance", id);
      const changesDetails =
        details.assigneeId !== undefined || details.dueDate !== undefined;
      if (changesDetails) {
        await assertTeamMemberUser(ctx.db, details.assigneeId, teamId);
      }
      const reopens = status === ProcessStatus.OPEN;
      const { reopened, detailsChange, closed } = await ctx.db.$transaction(
        async (tx) => {
          const reopened = reopens
            ? await changeStatus(ctx, tx, { id, value: status })
            : undefined;
          const detailsChange = changesDetails
            ? await changeDetails(ctx, tx, { id, ...details })
            : undefined;
          const closed =
            status !== undefined && !reopens
              ? await changeStatus(ctx, tx, { id, value: status, reason })
              : undefined;
          return { reopened, detailsChange, closed };
        },
      );
      // only once all of it is saved
      if (reopened) await reportStatus(ctx, ProcessStatus.OPEN, reopened);
      if (detailsChange) reportDetails(ctx, detailsChange);
      if (closed && status) await reportStatus(ctx, status, closed);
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
        return updateProcessToTemplate(tx, input.id, ctx.user.id);
      });
      if (!result) throw new TRPCError({ code: "NOT_FOUND" });
      const { addedStepIds, ...counts } = result;
      await audit(ctx.db, {
        action: "PROCESS_UPDATED_TO_TEMPLATE",
        actor: actorOf(ctx),
        target: { id: input.id, name: result.templateName },
        team: { id: teamId },
        details: { added: result.added, removed: result.removed },
      });
      if (addedStepIds.length > 0) {
        void notifyStepsAssigned(ctx.db, {
          instanceId: input.id,
          actorId: ctx.user.id,
          stepIds: addedStepIds,
        });
      }
      return counts;
    }),

  updateValue: protectedProcedure
    .input(updateInstanceValueInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "instanceField", input.id);
      const { updated, newSteps } = await ctx.db.$transaction(async (tx) => {
        const field = await tx.instanceField.findUnique({
          where: { id: input.id },
          select: {
            ...parentSelect,
            label: true,
            value: true,
            fieldType: true,
            options: true,
          },
        });
        assertOpen(field?.instance);
        const problem = checkFieldValue(field, input.value);
        if (problem) {
          throw new TRPCError({ code: "BAD_REQUEST", message: problem });
        }

        const updated = await tx.instanceField.update({
          where: { id: input.id },
          data: { value: input.value },
        });
        await recordProcessEvent(tx, {
          instanceId: field.instanceId,
          userId: ctx.user.id,
          type: "FIELD_CHANGED",
          target: { id: input.id, name: field.label },
          oldValue: field.value,
          newValue: input.value,
        });

        // steps with an assignee that only apply since this change
        const applies = (
          step: Parameters<typeof isStepVisible>[0],
          value: string,
        ) => isStepVisible(step, [{ id: input.id, value }]);
        const newSteps =
          field.fieldType === "SELECT" && field.value !== input.value
            ? (
                await tx.instanceTask.findMany({
                  where: {
                    conditionFieldId: input.id,
                    status: "OPEN",
                    assigneeId: { not: null },
                  },
                  select: { id: true, ...stepConditionSelect },
                })
              ).filter(
                (step) =>
                  applies(step, input.value) && !applies(step, field.value),
              )
            : [];
        return { updated, newSteps };
      });
      if (newSteps.length > 0) {
        void notifyStepsAssigned(ctx.db, {
          instanceId: updated.instanceId,
          actorId: ctx.user.id,
          stepIds: newSteps.map((step) => step.id),
        });
      }
      return updated;
    }),

  /** Ticks a step off or reopens it. */
  updateState: protectedProcedure
    .input(updateInstanceTaskStateInput)
    .mutation(({ ctx, input }) =>
      setStepStatus(ctx, input.id, input.value ? "COMPLETED" : "OPEN"),
    ),

  /** Sets a step to open, completed or not applicable. */
  updateStepStatus: protectedProcedure
    .input(updateInstanceTaskStatusInput)
    .mutation(({ ctx, input }) => setStepStatus(ctx, input.id, input.status)),

  updateStepNote: protectedProcedure
    .input(updateInstanceTaskNoteInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "instanceTask", input.id);
      return ctx.db.$transaction(async (tx) => {
        const step = await tx.instanceTask.findUnique({
          where: { id: input.id },
          select: { ...parentSelect, title: true, note: true },
        });
        assertOpen(step?.instance);

        const updated = await tx.instanceTask.update({
          where: { id: input.id },
          data: { note: input.note.trim() === "" ? null : input.note },
        });
        await recordProcessEvent(tx, {
          instanceId: step.instanceId,
          userId: ctx.user.id,
          type: "STEP_NOTE_CHANGED",
          target: { id: input.id, name: step.title },
          oldValue: step.note,
          newValue: input.note,
        });
        return updated;
      });
    }),

  /** Changes the assignee or the due date of a step of an open process. */
  updateStepDetails: protectedProcedure
    .input(updateInstanceDetailsInput)
    .mutation(async ({ ctx, input }) => {
      const teamId = await assertResourceRole(ctx, "instanceTask", input.id);
      await assertTeamMemberUser(ctx.db, input.assigneeId, teamId);
      const { updated, previous } = await ctx.db.$transaction(async (tx) => {
        const previous = await tx.instanceTask.findUnique({
          where: { id: input.id },
          select: { ...parentSelect, title: true, ...detailsSelect },
        });
        assertOpen(previous?.instance);
        const updated = await tx.instanceTask.update({
          where: { id: input.id },
          data: detailsData(input),
          include: { assignee: { select: publicUserSelect } },
        });
        await recordDetails(
          tx,
          {
            instanceId: previous.instanceId,
            userId: ctx.user.id,
            step: { id: input.id, name: previous.title },
          },
          previous,
          updated,
        );
        return { updated, previous };
      });
      if (
        updated.assigneeId !== null &&
        updated.assigneeId !== previous.assigneeId
      ) {
        void notifyStepsAssigned(ctx.db, {
          instanceId: updated.instanceId,
          actorId: ctx.user.id,
          stepIds: [updated.id],
          assignedByActor: true,
        });
      }
      return updated;
    }),

  /** Signs a process; signing again replaces the signature. */
  updateSignature: protectedProcedure
    .input(updateSignatureInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "signature", input.id);
      return ctx.db.$transaction(async (tx) => {
        const signature = await tx.signature.findUnique({
          where: { id: input.id },
          select: parentSelect,
        });
        assertOpen(signature?.instance);

        const now = new Date();
        const updated = await tx.signature.update({
          where: { id: input.id },
          data: {
            signature: input.value,
            signerName: input.signerName,
            signedAt: now,
            signedById: ctx.user.id,
          },
        });
        await recordProcessEvent(
          tx,
          {
            instanceId: signature.instanceId,
            userId: ctx.user.id,
            type: "SIGNED",
            newValue: input.signerName,
          },
          now,
        );
        return updated;
      });
    }),
});
