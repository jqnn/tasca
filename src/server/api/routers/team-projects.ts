import { TRPCError } from "@trpc/server";
import { assertTemplateActive } from "~/server/processes";
import {
  assertResourceRole,
  assertTeamRole,
  createTRPCRouter,
  getMemberRole,
  hasTeamRole,
  protectedProcedure,
  publicUserSelect,
  resolveTeamId,
} from "~/server/api/trpc";
import { InstanceStatus, type Prisma, TeamRole } from "@prisma/client";
import {
  createProjectInput,
  createProjectStatusInput,
  createProjectTaskInput,
  createTimeEntryInput,
  findProjectsInput,
  idInput,
  isoDateToDate,
  isProjectComplete,
  reorderProjectStatusesInput,
  updateProjectStateInput,
  updateProjectStatusInput,
  updateProjectTaskInput,
  updateProjectTaskStateInput,
  updateTimeEntryInput,
} from "~/lib/validators";
import {
  defaultProjectStatuses,
  firstStatus,
  hasRequiredStatuses,
  PROJECT_STATUS_MAX,
  replacementStatus,
  sortStatuses,
} from "~/lib/project-status";
import { resolveLocale } from "../../../../i18n/locale";
import { actorOf, audit } from "~/server/audit";
import { notifyTaskAssigned } from "~/server/notifications";
import { emitWebhookEvent, projectEventData } from "~/server/webhooks";
import type { db as Db } from "~/server/db";

type Database = typeof Db | Prisma.TransactionClient;

const statusSelect = {
  id: true,
  name: true,
  color: true,
  order: true,
  done: true,
} as const;

/** Task completion that follows from a status. */
function completionOf(status: { done: boolean }): InstanceStatus {
  return status.done ? InstanceStatus.COMPLETED : InstanceStatus.OPEN;
}

/** Stored description: trailing whitespace dropped, empty → `null`. */
function normalizeDescription(value: string | null | undefined) {
  if (value == null) return value;
  const trimmed = value.trimEnd();
  return trimmed.trim() === "" ? null : trimmed;
}

/**
 * Loads a project with its statuses. Changes to tasks and statuses are only
 * allowed while the project is open.
 */
async function loadOpenProject(database: Database, projectId: number) {
  const project = await database.project.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      teamId: true,
      status: true,
      ProjectStatus: { select: statusSelect },
    },
  });
  if (!project) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }
  if (project.status !== InstanceStatus.OPEN) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "The project is completed.",
    });
  }
  return project;
}

async function loadTask(database: Database, taskId: number) {
  const task = await database.projectTask.findUnique({
    where: { id: taskId },
    select: { id: true, projectId: true, editorId: true },
  });
  if (!task) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }
  return task;
}

/** The editor of a task has to be a member of the project's team. */
async function assertEditor(
  database: typeof Db,
  editorId: number | null | undefined,
  teamId: number,
) {
  if (editorId == null) return;
  if (!(await getMemberRole(database, editorId, teamId))) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid editor." });
  }
}

/** Time tracked on each of the given tasks, in minutes (tasks without entries are missing). */
async function trackedMinutesOf(database: typeof Db, taskIds: number[]) {
  if (taskIds.length === 0) return new Map<number, number>();
  const sums = await database.timeEntry.groupBy({
    by: ["taskId"],
    where: { taskId: { in: taskIds } },
    _sum: { minutes: true },
  });
  return new Map(sums.map((sum) => [sum.taskId, sum._sum.minutes ?? 0]));
}

const timeEntrySelect = {
  id: true,
  taskId: true,
  userId: true,
  user: { select: publicUserSelect },
  date: true,
  minutes: true,
  note: true,
  createdAt: true,
  updatedAt: true,
} as const;

/** Stored note: trimmed, empty → `null`. */
function normalizeNote(value: string | null | undefined) {
  if (value == null) return value;
  return value === "" ? null : value;
}

/**
 * Loads a time entry for a change: its project has to be open, and the caller
 * has to be its author or an administrator of the team.
 */
async function loadEditableTimeEntry(
  database: typeof Db,
  entryId: number,
  userId: number,
  role: TeamRole,
) {
  const entry = await database.timeEntry.findUnique({
    where: { id: entryId },
    select: { id: true, userId: true, task: { select: { projectId: true } } },
  });
  if (!entry) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }
  if (entry.userId !== userId && !hasTeamRole(role, TeamRole.ADMINISTRATOR)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only the author or a team administrator can change this entry.",
    });
  }
  await loadOpenProject(database, entry.task.projectId);
  return entry;
}

export type TaskCounts = { total: number; completed: number };

/**
 * Tasks and completed tasks per project, counted by the database. Projects
 * without tasks are missing.
 */
export async function taskCountsOf(
  database: typeof Db,
  project: Prisma.ProjectWhereInput,
) {
  const rows = await database.projectTask.groupBy({
    by: ["projectId", "status"],
    where: { project },
    _count: { _all: true },
  });
  const counts = new Map<number, TaskCounts>();
  for (const row of rows) {
    const count = counts.get(row.projectId) ?? { total: 0, completed: 0 };
    count.total += row._count._all;
    if (row.status === InstanceStatus.COMPLETED) {
      count.completed += row._count._all;
    }
    counts.set(row.projectId, count);
  }
  return counts;
}

/** Adds `taskCounts`, the progress shown in project lists. */
export function withTaskCounts<T extends { id: number }>(
  projects: T[],
  counts: Map<number, TaskCounts>,
) {
  return projects.map((project) => ({
    ...project,
    taskCounts: counts.get(project.id) ?? { total: 0, completed: 0 },
  }));
}

function findStatus<T extends { id: number }>(statuses: T[], statusId: number) {
  const status = statuses.find((candidate) => candidate.id === statusId);
  if (!status) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid status." });
  }
  return status;
}

function missingStatusesError() {
  return new TRPCError({
    code: "PRECONDITION_FAILED",
    message: "A project needs at least one open and one done status.",
  });
}

export const teamProjectsRouter = createTRPCRouter({
  findAll: protectedProcedure
    .input(findProjectsInput)
    .query(async ({ ctx, input }) => {
      const { teamId } = input;
      await assertTeamRole(ctx, teamId);

      const where = input.completed
        ? { teamId }
        : { teamId, status: InstanceStatus.OPEN };

      const [projects, counts] = await Promise.all([
        ctx.db.project.findMany({ where }),
        taskCountsOf(ctx.db, where),
      ]);
      return withTaskCounts(projects, counts);
    }),

  find: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    await assertResourceRole(ctx, "project", input.id);
    const project = await ctx.db.project.findUnique({
      where: { id: input.id },
      include: {
        ProjectStatus: {
          select: statusSelect,
          orderBy: [{ order: "asc" }, { id: "asc" }],
        },
        ProjectTask: {
          include: {
            editor: { select: publicUserSelect },
          },
        },
      },
    });
    if (!project) return project;
    const tracked = await trackedMinutesOf(
      ctx.db,
      project.ProjectTask.map((task) => task.id),
    );
    return {
      ...project,
      ProjectTask: project.ProjectTask.map((task) => ({
        ...task,
        /** Sum of the task's time entries, in minutes. */
        trackedMinutes: tracked.get(task.id) ?? 0,
      })),
    };
  }),

  /** A single task with its status and editor. */
  findTask: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    await assertResourceRole(ctx, "projectTask", input.id);
    const task = await ctx.db.projectTask.findUnique({
      where: { id: input.id },
      include: {
        editor: { select: publicUserSelect },
        projectStatus: { select: statusSelect },
      },
    });
    if (!task) {
      throw new TRPCError({ code: "NOT_FOUND" });
    }
    const tracked = await trackedMinutesOf(ctx.db, [task.id]);
    return { ...task, trackedMinutes: tracked.get(task.id) ?? 0 };
  }),

  /**
   * Time entries of a task, newest day first. `editable` says whether the
   * caller may change the entry (author or team administrator, open project).
   */
  findTimeEntries: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => {
      const role = await assertTeamRole(
        ctx,
        await resolveTeamId(ctx.db, "projectTask", input.id),
      );
      const task = await ctx.db.projectTask.findUnique({
        where: { id: input.id },
        select: { project: { select: { status: true } } },
      });
      if (!task) {
        throw new TRPCError({ code: "NOT_FOUND" });
      }
      const entries = await ctx.db.timeEntry.findMany({
        where: { taskId: input.id },
        select: timeEntrySelect,
        orderBy: [{ date: "desc" }, { id: "desc" }],
      });
      const open = task.project.status === InstanceStatus.OPEN;
      const admin = hasTeamRole(role, TeamRole.ADMINISTRATOR);
      return entries.map((entry) => ({
        ...entry,
        editable: open && (admin || entry.userId === ctx.user.id),
      }));
    }),

  /** Books time on a task for the caller. Only while the project is open. */
  createTimeEntry: protectedProcedure
    .input(createTimeEntryInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "projectTask", input.taskId);
      const task = await loadTask(ctx.db, input.taskId);
      await loadOpenProject(ctx.db, task.projectId);
      return ctx.db.timeEntry.create({
        data: {
          taskId: task.id,
          userId: ctx.user.id,
          minutes: input.minutes,
          date: isoDateToDate(input.date),
          note: normalizeNote(input.note) ?? null,
        },
        select: timeEntrySelect,
      });
    }),

  updateTimeEntry: protectedProcedure
    .input(updateTimeEntryInput)
    .mutation(async ({ ctx, input }) => {
      const role = await assertTeamRole(
        ctx,
        await resolveTeamId(ctx.db, "timeEntry", input.id),
      );
      await loadEditableTimeEntry(ctx.db, input.id, ctx.user.id, role);

      const data: Prisma.TimeEntryUncheckedUpdateInput = {};
      if (input.minutes !== undefined) data.minutes = input.minutes;
      if (input.date !== undefined) data.date = isoDateToDate(input.date);
      if (input.note !== undefined) data.note = normalizeNote(input.note);

      return ctx.db.timeEntry.update({
        where: { id: input.id },
        data,
        select: timeEntrySelect,
      });
    }),

  deleteTimeEntry: protectedProcedure
    .input(idInput)
    .mutation(async ({ ctx, input }) => {
      const role = await assertTeamRole(
        ctx,
        await resolveTeamId(ctx.db, "timeEntry", input.id),
      );
      await loadEditableTimeEntry(ctx.db, input.id, ctx.user.id, role);
      await ctx.db.timeEntry.delete({ where: { id: input.id } });
    }),

  create: protectedProcedure
    .input(createProjectInput)
    .mutation(async ({ ctx, input }) => {
      await assertTeamRole(ctx, input.teamId);
      if (
        input.templateId &&
        (await resolveTeamId(ctx.db, "template", input.templateId)) !==
          input.teamId
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "The template belongs to another team.",
        });
      }
      if (input.templateId) {
        await assertTemplateActive(ctx.db, input.templateId);
      }
      const locale = resolveLocale(ctx.headers.get("accept-language"));
      const project = await ctx.db.$transaction(async (tx) => {
        const { ProjectStatus: statuses, ...created } = await tx.project.create(
          {
            data: {
              name: input.name,
              description: input.description,
              createdById: ctx.user.id,
              teamId: input.teamId,
              ProjectStatus: { create: defaultProjectStatuses(locale) },
            },
            include: {
              ProjectStatus: { select: { id: true, done: true, order: true } },
            },
          },
        );
        if (input.templateId) {
          // the template's steps become open tasks, in the template's order
          const steps = await tx.templateTask.findMany({
            where: { templateId: input.templateId },
            orderBy: [{ order: "asc" }, { id: "asc" }],
            select: { task: true, description: true },
          });
          const open = firstStatus(statuses, false);
          if (steps.length > 0) {
            await tx.projectTask.createMany({
              data: steps.map((step) => ({
                projectId: created.id,
                task: step.task,
                description: normalizeDescription(step.description) ?? null,
                statusId: open?.id ?? null,
                status: InstanceStatus.OPEN,
              })),
            });
          }
        }
        return created;
      });
      await audit(ctx.db, {
        action: "PROJECT_CREATED",
        actor: actorOf(ctx),
        target: { id: project.id, name: project.name },
        team: { id: project.teamId },
      });
      emitWebhookEvent(ctx.db, "project.created", {
        teamId: project.teamId,
        actorId: ctx.user.id,
        data: projectEventData(project),
      });
      return project;
    }),

  createTask: protectedProcedure
    .input(createProjectTaskInput)
    .mutation(async ({ ctx, input }) => {
      const teamId = await assertResourceRole(ctx, "project", input.projectId);
      const project = await loadOpenProject(ctx.db, input.projectId);
      await assertEditor(ctx.db, input.editorId, teamId);

      const status =
        input.statusId !== undefined
          ? findStatus(project.ProjectStatus, input.statusId)
          : (firstStatus(project.ProjectStatus, false) ??
            sortStatuses(project.ProjectStatus)[0]);

      const created = await ctx.db.projectTask.create({
        data: {
          task: input.task,
          description: normalizeDescription(input.description) ?? null,
          projectId: input.projectId,
          statusId: status?.id ?? null,
          status: status ? completionOf(status) : InstanceStatus.OPEN,
          editorId: input.editorId ?? null,
          dueDate: input.dueDate ? isoDateToDate(input.dueDate) : null,
        },
      });
      if (created.editorId !== null) {
        void notifyTaskAssigned(ctx.db, {
          taskId: created.id,
          actorId: ctx.user.id,
        });
      }
      return created;
    }),

  updateTask: protectedProcedure
    .input(updateProjectTaskInput)
    .mutation(async ({ ctx, input }) => {
      const teamId = await assertResourceRole(ctx, "projectTask", input.id);
      const task = await loadTask(ctx.db, input.id);
      const project = await loadOpenProject(ctx.db, task.projectId);
      await assertEditor(ctx.db, input.editorId, teamId);

      const data: Prisma.ProjectTaskUncheckedUpdateInput = {};
      if (input.task !== undefined) data.task = input.task;
      if (input.description !== undefined) {
        data.description = normalizeDescription(input.description);
      }
      if (input.editorId !== undefined) data.editorId = input.editorId;
      if (input.dueDate !== undefined) {
        data.dueDate = input.dueDate ? isoDateToDate(input.dueDate) : null;
      }
      if (input.statusId !== undefined) {
        const status = findStatus(project.ProjectStatus, input.statusId);
        data.statusId = status.id;
        data.status = completionOf(status);
      }

      const updated = await ctx.db.projectTask.update({
        where: { id: input.id },
        data,
      });
      if (updated.editorId !== null && updated.editorId !== task.editorId) {
        void notifyTaskAssigned(ctx.db, {
          taskId: updated.id,
          actorId: ctx.user.id,
        });
      }
      return updated;
    }),

  deleteTask: protectedProcedure
    .input(idInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "projectTask", input.id);
      const task = await loadTask(ctx.db, input.id);
      await loadOpenProject(ctx.db, task.projectId);
      return ctx.db.projectTask.delete({ where: { id: input.id } });
    }),

  updateProjectState: protectedProcedure
    .input(updateProjectStateInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "project", input.id);
      // filled inside the transaction, read for the audit entry afterwards
      const previous: { status: InstanceStatus | null } = { status: null };
      const updated = await ctx.db.$transaction(async (tx) => {
        const project = await tx.project.findUnique({
          where: { id: input.id },
          select: {
            status: true,
            ProjectTask: { select: { status: true } },
          },
        });

        if (!project) {
          throw new TRPCError({ code: "NOT_FOUND" });
        }
        previous.status = project.status;

        if (
          input.value === InstanceStatus.COMPLETED &&
          !isProjectComplete(project)
        ) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message:
              "All tasks must be completed before the project can be completed.",
          });
        }

        return tx.project.update({
          where: { id: input.id },
          data: { status: input.value },
        });
      });
      if (previous.status !== null && previous.status !== updated.status) {
        const completed = updated.status === InstanceStatus.COMPLETED;
        await audit(ctx.db, {
          action: completed ? "PROJECT_COMPLETED" : "PROJECT_REOPENED",
          actor: actorOf(ctx),
          target: { id: updated.id, name: updated.name },
          team: { id: updated.teamId },
        });
        emitWebhookEvent(
          ctx.db,
          completed ? "project.completed" : "project.reopened",
          {
            teamId: updated.teamId,
            actorId: ctx.user.id,
            data: projectEventData(updated),
          },
        );
      }
      return updated;
    }),

  /** Checkbox: moves the task to the first done status, or back to the first open one. */
  updateState: protectedProcedure
    .input(updateProjectTaskStateInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "projectTask", input.id);
      const task = await loadTask(ctx.db, input.id);
      const project = await loadOpenProject(ctx.db, task.projectId);

      const status = firstStatus(project.ProjectStatus, input.value);
      return ctx.db.projectTask.update({
        where: { id: input.id },
        data: {
          status: input.value ? "COMPLETED" : "OPEN",
          ...(status && { statusId: status.id }),
        },
      });
    }),

  createStatus: protectedProcedure
    .input(createProjectStatusInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "project", input.projectId);
      const project = await loadOpenProject(ctx.db, input.projectId);
      if (project.ProjectStatus.length >= PROJECT_STATUS_MAX) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `A project can have at most ${PROJECT_STATUS_MAX} statuses.`,
        });
      }

      const order =
        Math.max(-1, ...project.ProjectStatus.map((status) => status.order)) +
        1;
      return ctx.db.projectStatus.create({
        data: {
          projectId: input.projectId,
          name: input.name,
          color: input.color,
          done: input.done,
          order,
        },
        select: statusSelect,
      });
    }),

  updateStatus: protectedProcedure
    .input(updateProjectStatusInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "projectStatus", input.id);
      return ctx.db.$transaction(async (tx) => {
        const current = await tx.projectStatus.findUnique({
          where: { id: input.id },
          select: { projectId: true },
        });
        if (!current) {
          throw new TRPCError({ code: "NOT_FOUND" });
        }
        const project = await loadOpenProject(tx, current.projectId);
        const status = findStatus(project.ProjectStatus, input.id);

        const doneChanged =
          input.done !== undefined && input.done !== status.done;
        if (doneChanged) {
          const after = project.ProjectStatus.map((candidate) =>
            candidate.id === status.id
              ? { ...candidate, done: input.done! }
              : candidate,
          );
          if (!hasRequiredStatuses(after)) {
            throw missingStatusesError();
          }
          // the tasks in this status follow its new kind
          await tx.projectTask.updateMany({
            where: { statusId: status.id },
            data: { status: completionOf({ done: input.done! }) },
          });
        }

        return tx.projectStatus.update({
          where: { id: input.id },
          data: {
            name: input.name,
            color: input.color,
            done: input.done,
          },
          select: statusSelect,
        });
      });
    }),

  /** Deletes a status; its tasks move to the first remaining status of the same kind. */
  deleteStatus: protectedProcedure
    .input(idInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "projectStatus", input.id);
      return ctx.db.$transaction(async (tx) => {
        const current = await tx.projectStatus.findUnique({
          where: { id: input.id },
          select: { projectId: true },
        });
        if (!current) {
          throw new TRPCError({ code: "NOT_FOUND" });
        }
        const project = await loadOpenProject(tx, current.projectId);
        const status = findStatus(project.ProjectStatus, input.id);

        const remaining = project.ProjectStatus.filter(
          (candidate) => candidate.id !== status.id,
        );
        const replacement = replacementStatus(project.ProjectStatus, status);
        if (!replacement || !hasRequiredStatuses(remaining)) {
          throw missingStatusesError();
        }

        await tx.projectTask.updateMany({
          where: { statusId: status.id },
          data: {
            statusId: replacement.id,
            status: completionOf(replacement),
          },
        });
        await tx.projectStatus.delete({ where: { id: status.id } });
        return { replacementId: replacement.id };
      });
    }),

  reorderStatuses: protectedProcedure
    .input(reorderProjectStatusesInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "project", input.projectId);
      const project = await loadOpenProject(ctx.db, input.projectId);
      const ids = new Set(project.ProjectStatus.map((status) => status.id));
      if (!input.items.every((item) => ids.has(item.id))) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Invalid status.",
        });
      }

      await ctx.db.$transaction(
        input.items.map((item) =>
          ctx.db.projectStatus.update({
            where: { id: item.id },
            data: { order: item.order },
          }),
        ),
      );
    }),
});
