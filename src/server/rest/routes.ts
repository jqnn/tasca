/**
 * Endpoints of the REST API (`/api/v1`). Every handler calls the same tRPC
 * procedures the web UI uses, as the API key's user, so validation and
 * team-based authorization are shared with the UI. Each route has to be
 * described in `openapi.ts` (checked by `routes.test.ts`).
 */
import { z } from "zod";
import { InstanceStatus, StepStatus } from "@prisma/client";
import type { createCaller } from "~/server/api/root";
import type { ApiKeyPrincipal } from "~/server/api-keys";
import {
  fieldValue,
  id,
  isoDate,
  name,
  statusColor,
  statusName,
  task as taskTitle,
  taskDescription,
  timeEntryMinutes,
  timeEntryNote,
  description as descriptionText,
  checkScheduleRule,
  dateToIsoDate,
  scheduleDayOfMonth,
  scheduleFrequency,
  scheduleInterval,
  scheduleMonth,
  scheduleWeekday,
  scheduleDueAfterDays,
  stepNote,
} from "~/lib/validators";
import { localToday } from "~/lib/process-schedule";
import { apiError, validationError } from "./errors";
import {
  serializeMe,
  serializeMember,
  serializeProcess,
  serializeProcessDetail,
  serializeProject,
  serializeProjectDetail,
  serializeSchedule,
  serializeStatus,
  serializeTask,
  serializeTeam,
  serializeTemplate,
  serializeTimeEntry,
} from "./serializers";

export type HttpMethod = "GET" | "POST" | "PATCH" | "DELETE";

export type RouteContext = {
  caller: ReturnType<typeof createCaller>;
  principal: ApiKeyPrincipal;
  /** Path parameters; all of them are positive integer ids. */
  params: Record<string, number>;
  query: URLSearchParams;
  /** Parsed JSON body, `undefined` when the request had none. */
  body: unknown;
};

export type RouteResult = { status: number; body?: unknown };

export type Route = {
  method: HttpMethod;
  /** Path below `/api/v1`, with `{name}` placeholders for ids. */
  path: string;
  handler: (ctx: RouteContext) => Promise<RouteResult>;
};

// ---------------------------------------------------------------------------
// input parsing

type Schema<T> = z.ZodType<T>;

function parseBody<T>(schema: Schema<T>, body: unknown): T {
  const result = schema.safeParse(body ?? {});
  if (!result.success) throw validationError(result.error, "body");
  return result.data;
}

function parseQuery<T>(schema: Schema<T>, query: URLSearchParams): T {
  const result = schema.safeParse(Object.fromEntries(query));
  if (!result.success) throw validationError(result.error, "query");
  return result.data;
}

const booleanParam = z
  .enum(["true", "false"])
  .transform((value) => value === "true");

const idParam = z
  .string()
  .regex(/^[1-9]\d{0,9}$/, "Expected a positive integer")
  .transform(Number)
  .pipe(id);

const ok = (data: unknown, extra?: Record<string, unknown>): RouteResult => ({
  status: 200,
  body: { data, ...extra },
});
const created = (data: unknown): RouteResult => ({
  status: 201,
  body: { data },
});
const noContent: RouteResult = { status: 204 };

function found<T>(value: T | null | undefined): T {
  if (value == null) throw apiError("NOT_FOUND");
  return value;
}

function atLeastOneField(value: Record<string, unknown>) {
  return Object.values(value).some((field) => field !== undefined);
}
const NO_FIELDS = "At least one field has to be given.";

// ---------------------------------------------------------------------------
// request bodies and query strings

const listProjectsQuery = z
  .object({ includeCompleted: booleanParam.optional() })
  .strict();

const createProjectBody = z
  .object({
    name,
    description: descriptionText.nullish(),
    templateId: id.nullish(),
  })
  .strict();

const stateBody = z.object({ status: z.nativeEnum(InstanceStatus) }).strict();

const listTasksQuery = z
  .object({
    completed: booleanParam.optional(),
    statusId: idParam.optional(),
    assigneeId: z.union([z.literal("none"), idParam]).optional(),
  })
  .strict();

const createTaskBody = z
  .object({
    title: taskTitle,
    description: taskDescription.nullish(),
    statusId: id.optional(),
    assigneeId: id.nullish(),
    dueDate: isoDate.nullish(),
  })
  .strict();

const updateTaskBody = z
  .object({
    title: taskTitle.optional(),
    description: taskDescription.nullable().optional(),
    statusId: id.optional(),
    assigneeId: id.nullable().optional(),
    dueDate: isoDate.nullable().optional(),
  })
  .strict()
  .refine(atLeastOneField, NO_FIELDS);

const createTimeEntryBody = z
  .object({
    minutes: timeEntryMinutes,
    date: isoDate,
    note: timeEntryNote.nullish(),
  })
  .strict();

const updateTimeEntryBody = z
  .object({
    minutes: timeEntryMinutes.optional(),
    date: isoDate.optional(),
    note: timeEntryNote.nullable().optional(),
  })
  .strict()
  .refine(atLeastOneField, NO_FIELDS);

const createStatusBody = z
  .object({
    name: statusName,
    color: statusColor,
    done: z.boolean(),
  })
  .strict();

const updateStatusBody = z
  .object({
    name: statusName.optional(),
    color: statusColor.optional(),
    done: z.boolean().optional(),
  })
  .strict()
  .refine(atLeastOneField, NO_FIELDS);

const listProcessesQuery = z
  .object({
    includeCompleted: booleanParam.optional(),
    limit: z
      .string()
      .regex(/^\d{1,3}$/, "Expected a number between 1 and 100")
      .transform(Number)
      .pipe(z.number().int().min(1).max(100))
      .optional(),
    cursor: idParam.optional(),
  })
  .strict();

const createProcessBody = z
  .object({
    templateId: id,
    assigneeId: id.nullish(),
    dueDate: isoDate.nullish(),
  })
  .strict();

const updateProcessBody = z
  .object({
    status: z.nativeEnum(InstanceStatus).optional(),
    assigneeId: id.nullable().optional(),
    dueDate: isoDate.nullable().optional(),
  })
  .strict()
  .refine(atLeastOneField, NO_FIELDS);

const processTaskBody = z
  .object({
    completed: z.boolean().optional(),
    status: z.nativeEnum(StepStatus).optional(),
    note: stepNote.nullable().optional(),
  })
  .strict()
  .refine(atLeastOneField, NO_FIELDS)
  .refine(
    (body) => body.completed === undefined || body.status === undefined,
    "Give either `completed` or `status`.",
  );

const processFieldBody = z.object({ value: fieldValue }).strict();

const scheduleRuleFields = {
  frequency: scheduleFrequency,
  interval: scheduleInterval,
  weekday: scheduleWeekday.nullable(),
  dayOfMonth: scheduleDayOfMonth.nullable(),
  month: scheduleMonth.nullable(),
  startDate: isoDate,
};

const createScheduleBody = z
  .object({
    ...scheduleRuleFields,
    interval: scheduleInterval.default(1),
    weekday: scheduleRuleFields.weekday.optional(),
    dayOfMonth: scheduleRuleFields.dayOfMonth.optional(),
    month: scheduleRuleFields.month.optional(),
    startDate: isoDate.optional(),
    active: z.boolean().default(true),
    assigneeId: id.nullish(),
    dueAfterDays: scheduleDueAfterDays.nullish(),
  })
  .strict()
  .superRefine(checkScheduleRule);

const updateScheduleBody = z
  .object({
    frequency: scheduleRuleFields.frequency.optional(),
    interval: scheduleRuleFields.interval.optional(),
    weekday: scheduleRuleFields.weekday.optional(),
    dayOfMonth: scheduleRuleFields.dayOfMonth.optional(),
    month: scheduleRuleFields.month.optional(),
    startDate: scheduleRuleFields.startDate.optional(),
    active: z.boolean().optional(),
    assigneeId: id.nullable().optional(),
    dueAfterDays: scheduleDueAfterDays.nullable().optional(),
  })
  .strict()
  .refine(atLeastOneField, NO_FIELDS);

const emptyQuery = z.object({}).strict();

// ---------------------------------------------------------------------------
// shared loaders

async function loadProject(ctx: RouteContext, projectId: number) {
  return found(await ctx.caller.teamProjects.find({ id: projectId }));
}

async function loadTask(ctx: RouteContext, taskId: number) {
  const task = await ctx.caller.teamProjects.findTask({ id: taskId });
  return serializeTask(task, task.projectStatus);
}

async function loadProcess(ctx: RouteContext, processId: number) {
  return found(await ctx.caller.instance.find({ id: processId }));
}

/** A process' task or field, which must belong to that process. */
async function loadProcessPart(
  ctx: RouteContext,
  part: "tasks" | "fields",
  partId: number,
) {
  const process = serializeProcessDetail(
    await loadProcess(ctx, ctx.params.processId!),
  );
  return found(process[part].find((item) => item.id === partId));
}

// ---------------------------------------------------------------------------
// routes

export const routes: Route[] = [
  {
    method: "GET",
    path: "/me",
    handler: async (ctx) => {
      parseQuery(emptyQuery, ctx.query);
      return ok(serializeMe(ctx.principal.user));
    },
  },

  // teams
  {
    method: "GET",
    path: "/teams",
    handler: async (ctx) => {
      parseQuery(emptyQuery, ctx.query);
      const memberships = await ctx.caller.team.findAll();
      return ok(
        memberships.map((membership) =>
          serializeTeam(membership.team, membership.role),
        ),
      );
    },
  },
  {
    method: "GET",
    path: "/teams/{teamId}",
    handler: async (ctx) => {
      parseQuery(emptyQuery, ctx.query);
      const team = found(
        await ctx.caller.team.find({ id: ctx.params.teamId! }),
      );
      const role =
        team.TeamMember.find(
          (member) => member.userId === ctx.principal.user.id,
        )?.role ?? null;
      return ok(serializeTeam(team, role));
    },
  },
  {
    method: "GET",
    path: "/teams/{teamId}/members",
    handler: async (ctx) => {
      parseQuery(emptyQuery, ctx.query);
      const members = await ctx.caller.teamMember.findAll({
        id: ctx.params.teamId!,
      });
      return ok(members.map(serializeMember));
    },
  },

  // projects
  {
    method: "GET",
    path: "/teams/{teamId}/projects",
    handler: async (ctx) => {
      const query = parseQuery(listProjectsQuery, ctx.query);
      const projects = await ctx.caller.teamProjects.findAll({
        teamId: ctx.params.teamId!,
        completed: query.includeCompleted ?? false,
      });
      return ok(
        projects
          .sort((a, b) => a.id - b.id)
          .map((project) => serializeProject(project)),
      );
    },
  },
  {
    method: "POST",
    path: "/teams/{teamId}/projects",
    handler: async (ctx) => {
      const body = parseBody(createProjectBody, ctx.body);
      const project = await ctx.caller.teamProjects.create({
        teamId: ctx.params.teamId!,
        name: body.name,
        description: body.description ?? undefined,
        templateId: body.templateId ?? null,
      });
      return created(
        serializeProjectDetail(await loadProject(ctx, project.id)),
      );
    },
  },
  {
    method: "GET",
    path: "/projects/{projectId}",
    handler: async (ctx) => {
      parseQuery(emptyQuery, ctx.query);
      return ok(
        serializeProjectDetail(await loadProject(ctx, ctx.params.projectId!)),
      );
    },
  },
  {
    method: "PATCH",
    path: "/projects/{projectId}",
    handler: async (ctx) => {
      const body = parseBody(stateBody, ctx.body);
      await ctx.caller.teamProjects.updateProjectState({
        id: ctx.params.projectId!,
        value: body.status,
      });
      return ok(
        serializeProjectDetail(await loadProject(ctx, ctx.params.projectId!)),
      );
    },
  },

  // project tasks
  {
    method: "GET",
    path: "/projects/{projectId}/tasks",
    handler: async (ctx) => {
      const query = parseQuery(listTasksQuery, ctx.query);
      const project = await loadProject(ctx, ctx.params.projectId!);
      const statuses = new Map(
        project.ProjectStatus.map((status) => [status.id, status]),
      );
      const tasks = project.ProjectTask.filter(
        (task) =>
          (query.completed === undefined ||
            (task.status === "COMPLETED") === query.completed) &&
          (query.statusId === undefined || task.statusId === query.statusId) &&
          (query.assigneeId === undefined ||
            task.editorId ===
              (query.assigneeId === "none" ? null : query.assigneeId)),
      ).sort((a, b) => a.id - b.id);
      return ok(tasks.map((task) => serializeTask(task, statuses)));
    },
  },
  {
    method: "POST",
    path: "/projects/{projectId}/tasks",
    handler: async (ctx) => {
      const body = parseBody(createTaskBody, ctx.body);
      const task = await ctx.caller.teamProjects.createTask({
        projectId: ctx.params.projectId!,
        task: body.title,
        description: body.description,
        statusId: body.statusId,
        editorId: body.assigneeId,
        dueDate: body.dueDate,
      });
      return created(await loadTask(ctx, task.id));
    },
  },
  {
    method: "GET",
    path: "/tasks/{taskId}",
    handler: async (ctx) => {
      parseQuery(emptyQuery, ctx.query);
      return ok(await loadTask(ctx, ctx.params.taskId!));
    },
  },
  {
    method: "PATCH",
    path: "/tasks/{taskId}",
    handler: async (ctx) => {
      const body = parseBody(updateTaskBody, ctx.body);
      await ctx.caller.teamProjects.updateTask({
        id: ctx.params.taskId!,
        task: body.title,
        description: body.description,
        statusId: body.statusId,
        editorId: body.assigneeId,
        dueDate: body.dueDate,
      });
      return ok(await loadTask(ctx, ctx.params.taskId!));
    },
  },
  {
    method: "POST",
    path: "/tasks/{taskId}/complete",
    handler: async (ctx) => {
      await ctx.caller.teamProjects.updateState({
        id: ctx.params.taskId!,
        value: true,
      });
      return ok(await loadTask(ctx, ctx.params.taskId!));
    },
  },
  {
    method: "POST",
    path: "/tasks/{taskId}/reopen",
    handler: async (ctx) => {
      await ctx.caller.teamProjects.updateState({
        id: ctx.params.taskId!,
        value: false,
      });
      return ok(await loadTask(ctx, ctx.params.taskId!));
    },
  },
  {
    method: "DELETE",
    path: "/tasks/{taskId}",
    handler: async (ctx) => {
      await ctx.caller.teamProjects.deleteTask({ id: ctx.params.taskId! });
      return noContent;
    },
  },

  // time entries
  {
    method: "GET",
    path: "/tasks/{taskId}/time-entries",
    handler: async (ctx) => {
      parseQuery(emptyQuery, ctx.query);
      const entries = await ctx.caller.teamProjects.findTimeEntries({
        id: ctx.params.taskId!,
      });
      return ok(entries.map(serializeTimeEntry));
    },
  },
  {
    method: "POST",
    path: "/tasks/{taskId}/time-entries",
    handler: async (ctx) => {
      const body = parseBody(createTimeEntryBody, ctx.body);
      const entry = await ctx.caller.teamProjects.createTimeEntry({
        taskId: ctx.params.taskId!,
        minutes: body.minutes,
        date: body.date,
        note: body.note,
      });
      return created(serializeTimeEntry(entry));
    },
  },
  {
    method: "PATCH",
    path: "/time-entries/{timeEntryId}",
    handler: async (ctx) => {
      const body = parseBody(updateTimeEntryBody, ctx.body);
      const entry = await ctx.caller.teamProjects.updateTimeEntry({
        id: ctx.params.timeEntryId!,
        ...body,
      });
      return ok(serializeTimeEntry(entry));
    },
  },
  {
    method: "DELETE",
    path: "/time-entries/{timeEntryId}",
    handler: async (ctx) => {
      await ctx.caller.teamProjects.deleteTimeEntry({
        id: ctx.params.timeEntryId!,
      });
      return noContent;
    },
  },

  // project statuses
  {
    method: "GET",
    path: "/projects/{projectId}/statuses",
    handler: async (ctx) => {
      parseQuery(emptyQuery, ctx.query);
      const project = await loadProject(ctx, ctx.params.projectId!);
      return ok(project.ProjectStatus.map(serializeStatus));
    },
  },
  {
    method: "POST",
    path: "/projects/{projectId}/statuses",
    handler: async (ctx) => {
      const body = parseBody(createStatusBody, ctx.body);
      const status = await ctx.caller.teamProjects.createStatus({
        projectId: ctx.params.projectId!,
        ...body,
      });
      return created(serializeStatus(status));
    },
  },
  {
    method: "PATCH",
    path: "/statuses/{statusId}",
    handler: async (ctx) => {
      const body = parseBody(updateStatusBody, ctx.body);
      const status = await ctx.caller.teamProjects.updateStatus({
        id: ctx.params.statusId!,
        ...body,
      });
      return ok(serializeStatus(status));
    },
  },
  {
    method: "DELETE",
    path: "/statuses/{statusId}",
    handler: async (ctx) => {
      await ctx.caller.teamProjects.deleteStatus({ id: ctx.params.statusId! });
      return noContent;
    },
  },

  // recurring processes
  {
    method: "GET",
    path: "/templates/{templateId}/schedules",
    handler: async (ctx) => {
      parseQuery(emptyQuery, ctx.query);
      const schedules = await ctx.caller.processSchedule.findByTemplate({
        templateId: ctx.params.templateId!,
      });
      return ok(schedules.map(serializeSchedule));
    },
  },
  {
    method: "POST",
    path: "/templates/{templateId}/schedules",
    handler: async (ctx) => {
      const { active, ...rule } = parseBody(createScheduleBody, ctx.body);
      let schedule = await ctx.caller.processSchedule.create({
        ...rule,
        templateId: ctx.params.templateId!,
        startDate: rule.startDate ?? dateToIsoDate(localToday()),
      });
      if (!active) {
        schedule = await ctx.caller.processSchedule.setActive({
          id: schedule.id,
          active: false,
        });
      }
      return created(serializeSchedule(schedule));
    },
  },
  {
    method: "GET",
    path: "/schedules/{scheduleId}",
    handler: async (ctx) => {
      parseQuery(emptyQuery, ctx.query);
      return ok(
        serializeSchedule(
          await ctx.caller.processSchedule.find({ id: ctx.params.scheduleId! }),
        ),
      );
    },
  },
  {
    method: "PATCH",
    path: "/schedules/{scheduleId}",
    handler: async (ctx) => {
      const { active, assigneeId, dueAfterDays, ...changes } = parseBody(
        updateScheduleBody,
        ctx.body,
      );
      const id = ctx.params.scheduleId!;
      const current = await ctx.caller.processSchedule.find({ id });

      if (
        assigneeId !== undefined ||
        dueAfterDays !== undefined ||
        Object.values(changes).some((value) => value !== undefined)
      ) {
        // the rule as a whole has to be valid after the change, e.g. a
        // switch to WEEKLY needs a weekday
        const rule = parseBody(
          z.object(scheduleRuleFields).superRefine(checkScheduleRule),
          {
            frequency: current.frequency,
            interval: current.interval,
            weekday: current.weekday,
            dayOfMonth: current.dayOfMonth,
            month: current.month,
            startDate: dateToIsoDate(current.startDate),
            ...changes,
          },
        );
        await ctx.caller.processSchedule.update({
          ...rule,
          id,
          assigneeId,
          dueAfterDays,
        });
      }
      if (active !== undefined) {
        await ctx.caller.processSchedule.setActive({ id, active });
      }
      return ok(
        serializeSchedule(await ctx.caller.processSchedule.find({ id })),
      );
    },
  },
  {
    method: "DELETE",
    path: "/schedules/{scheduleId}",
    handler: async (ctx) => {
      await ctx.caller.processSchedule.delete({ id: ctx.params.scheduleId! });
      return noContent;
    },
  },

  // templates and processes
  {
    method: "GET",
    path: "/teams/{teamId}/templates",
    handler: async (ctx) => {
      parseQuery(emptyQuery, ctx.query);
      const templates = await ctx.caller.template.findAll({
        teamId: ctx.params.teamId!,
        includeInactive: true,
      });
      return ok(templates.sort((a, b) => a.id - b.id).map(serializeTemplate));
    },
  },
  {
    method: "GET",
    path: "/teams/{teamId}/processes",
    handler: async (ctx) => {
      const query = parseQuery(listProcessesQuery, ctx.query);
      const page = await ctx.caller.instance.findAll({
        teamId: ctx.params.teamId!,
        completed: query.includeCompleted ?? false,
        limit: query.limit ?? 50,
        cursor: query.cursor,
      });
      return ok(page.instances.map(serializeProcess), {
        nextCursor: page.nextCursor,
      });
    },
  },
  {
    method: "POST",
    path: "/teams/{teamId}/processes",
    handler: async (ctx) => {
      const body = parseBody(createProcessBody, ctx.body);
      const process = found(
        await ctx.caller.instance.create({
          teamId: ctx.params.teamId!,
          templateId: body.templateId,
          assigneeId: body.assigneeId,
          dueDate: body.dueDate,
        }),
      );
      return created(
        serializeProcessDetail(await loadProcess(ctx, process.id)),
      );
    },
  },
  {
    method: "GET",
    path: "/processes/{processId}",
    handler: async (ctx) => {
      parseQuery(emptyQuery, ctx.query);
      return ok(
        serializeProcessDetail(await loadProcess(ctx, ctx.params.processId!)),
      );
    },
  },
  {
    method: "PATCH",
    path: "/processes/{processId}",
    handler: async (ctx) => {
      const body = parseBody(updateProcessBody, ctx.body);
      const processId = ctx.params.processId!;
      if (body.assigneeId !== undefined || body.dueDate !== undefined) {
        // assignee and due date can only change while the process is open:
        // reopen first, change them, then complete again if asked to
        if (body.status === "OPEN") {
          await ctx.caller.instance.updateInstanceState({
            id: processId,
            value: "OPEN",
          });
        }
        await ctx.caller.instance.updateDetails({
          id: processId,
          assigneeId: body.assigneeId,
          dueDate: body.dueDate,
        });
      }
      if (body.status !== undefined) {
        await ctx.caller.instance.updateInstanceState({
          id: processId,
          value: body.status,
        });
      }
      return ok(
        serializeProcessDetail(await loadProcess(ctx, ctx.params.processId!)),
      );
    },
  },
  {
    method: "PATCH",
    path: "/processes/{processId}/tasks/{taskId}",
    handler: async (ctx) => {
      const body = parseBody(processTaskBody, ctx.body);
      const taskId = ctx.params.taskId!;
      await loadProcessPart(ctx, "tasks", taskId);
      if (body.note !== undefined) {
        await ctx.caller.instance.updateStepNote({
          id: taskId,
          note: body.note ?? "",
        });
      }
      if (body.completed !== undefined) {
        await ctx.caller.instance.updateState({
          id: taskId,
          value: body.completed,
        });
      }
      if (body.status !== undefined) {
        await ctx.caller.instance.updateStepStatus({
          id: taskId,
          status: body.status,
        });
      }
      return ok(await loadProcessPart(ctx, "tasks", ctx.params.taskId!));
    },
  },
  {
    method: "PATCH",
    path: "/processes/{processId}/fields/{fieldId}",
    handler: async (ctx) => {
      const body = parseBody(processFieldBody, ctx.body);
      await loadProcessPart(ctx, "fields", ctx.params.fieldId!);
      await ctx.caller.instance.updateValue({
        id: ctx.params.fieldId!,
        value: body.value,
      });
      return ok(await loadProcessPart(ctx, "fields", ctx.params.fieldId!));
    },
  },
];
