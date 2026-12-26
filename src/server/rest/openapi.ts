/**
 * Description of the REST API: the single source for the OpenAPI document
 * (`GET /api/v1/openapi.json`), the documentation page in the dashboard
 * (`/dashboard/api/docs`) and `docs/API*.md`. Every route in `routes.ts` needs
 * an entry here. The texts are English; translations live in `openapi.de.ts`.
 */
import {
  PROJECT_STATUS_COLORS,
  PROJECT_STATUS_MAX,
} from "~/lib/project-status";
import { PROCESS_EVENT_TYPES } from "~/lib/process-history";
import { SCHEDULE_INTERVAL_MAX } from "~/lib/process-schedule";
import {
  CANCEL_REASON_MAX,
  DESCRIPTION_MAX,
  DUE_AFTER_DAYS_MAX,
  FIELD_VALUE_MAX,
  NAME_MAX,
  SCHEDULES_PER_TEMPLATE_MAX,
  SEARCH_QUERY_MAX,
  STATUS_NAME_MAX,
  STEP_NOTE_MAX,
  TASK_DESCRIPTION_MAX,
  TASK_MAX,
  TEMPLATE_ITEMS_MAX,
  TIME_ENTRY_MINUTES_MAX,
  TIME_ENTRY_NOTE_MAX,
} from "~/lib/validators/limits";
import type { LocalizedApi } from "./localize";
import type { HttpMethod } from "./routes";

type JsonSchema = Record<string, unknown>;

export type ApiParameter = {
  name: string;
  in: "path" | "query";
  description: string;
  required?: boolean;
  schema: JsonSchema;
  /** Used in the generated example requests. */
  example?: string | number | boolean;
};

export type ApiResponse = {
  status: number;
  description: string;
  /** Name of a schema in `components.schemas`, wrapped in `{ data }`. */
  schema?: string;
  list?: boolean;
  /** List responses that also carry `nextCursor`. */
  paginated?: boolean;
  example?: unknown;
};

export type ApiEndpoint = {
  method: HttpMethod;
  path: string;
  tag: ApiTag;
  operationId: string;
  summary: string;
  description?: string;
  parameters?: ApiParameter[];
  requestBody?: { schema: string; example: unknown };
  response: ApiResponse;
  /** Error codes besides 401 that the endpoint can return. */
  errors: ApiErrorStatus[];
};

type ApiErrorStatus = 400 | 403 | 404 | 409;

export const API_TAGS = [
  {
    name: "Account",
    description: "The user the API key belongs to.",
  },
  {
    name: "Teams",
    description:
      "Teams the user is a member of. Every other resource belongs to exactly one team.",
  },
  {
    name: "Projects",
    description:
      "Projects with free-form tasks. Changes to tasks and statuses are only possible while the project is open.",
  },
  {
    name: "Project tasks",
    description:
      "Tasks of a project. Each task is in one of the project's statuses; a task counts as completed when its status is a done status.",
  },
  {
    name: "Time entries",
    description:
      "Time booked on project tasks. A task can have any number of entries; its `trackedMinutes` is their sum. Every team member can book time for themselves. Only the author or a team administrator can change or delete an entry, and only while the project is open.",
  },
  {
    name: "Project statuses",
    description: `The columns of a project's board, e.g. "Open", "In review", "Done". A project has at most ${PROJECT_STATUS_MAX} statuses and always keeps at least one open and one done status.`,
  },
  {
    name: "Processes",
    description:
      "Templates and the processes started from them: checklists of tasks and fields that are worked through one by one.",
  },
  {
    name: "Recurring processes",
    description: `Schedules that start a process from a template automatically, e.g. on the 1st of every month. Only team administrators can see and change them. Days are calendar days in the server's time zone; a due process starts shortly after midnight. If the server was down, missed days are caught up with a single process. A template has at most ${SCHEDULES_PER_TEMPLATE_MAX} schedules.`,
  },
] as const;

export type ApiTag = (typeof API_TAGS)[number]["name"];

// ---------------------------------------------------------------------------
// schemas

const idSchema = { type: "integer", minimum: 1, format: "int32" } as const;
const dateTime = { type: "string", format: "date-time" } as const;
const nullable = (schema: JsonSchema): JsonSchema => ({
  anyOf: [schema, { type: "null" }],
});
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const state = {
  type: "string",
  enum: ["OPEN", "COMPLETED"],
} as const;
const processState = {
  type: "string",
  enum: ["OPEN", "COMPLETED", "CANCELLED"],
} as const;
const day = { type: "string", format: "date" } as const;
const fieldType = {
  type: "string",
  enum: ["TEXT", "NUMBER", "DATE", "SELECT"],
} as const;
/** Values by template field, as sent in requests. */
const fieldValueList = {
  type: "array",
  maxItems: TEMPLATE_ITEMS_MAX,
  items: {
    type: "object",
    additionalProperties: false,
    required: ["fieldId", "value"],
    properties: {
      fieldId: idSchema,
      value: { type: "string", maxLength: FIELD_VALUE_MAX },
    },
  },
} as const;

const scheduleRuleProperties = {
  frequency: {
    type: "string",
    enum: ["DAILY", "WEEKLY", "MONTHLY", "YEARLY"],
  },
  interval: {
    type: "integer",
    minimum: 1,
    maximum: SCHEDULE_INTERVAL_MAX,
    description:
      "Every how many days, weeks, months or years, e.g. 3 with MONTHLY = every quarter.",
  },
  weekday: {
    ...nullable({ type: "integer", minimum: 1, maximum: 7 }),
    description: "WEEKLY only: 1 (Monday) to 7 (Sunday).",
  },
  dayOfMonth: {
    ...nullable({ type: "integer", minimum: 1, maximum: 31 }),
    description:
      "MONTHLY and YEARLY only. In shorter months, the last day of the month.",
  },
  month: {
    ...nullable({ type: "integer", minimum: 1, maximum: 12 }),
    description: "YEARLY only: 1 (January) to 12.",
  },
} as const;

const scheduleProcessProperties = {
  assignee: {
    ...nullable(ref("User")),
    description: "Assignee of the processes the schedule starts.",
  },
  dueAfterDays: {
    ...nullable({ type: "integer", minimum: 0, maximum: DUE_AFTER_DAYS_MAX }),
    description:
      "Due date of the processes the schedule starts, in days after their start.",
  },
} as const;

/** Request fields matching {@link scheduleProcessProperties}. */
const scheduleProcessInputProperties = {
  assigneeId: {
    ...nullable(idSchema),
    description:
      "A member of the template's team; assignee of the processes the schedule starts.",
  },
  dueAfterDays: scheduleProcessProperties.dueAfterDays,
  values: {
    ...fieldValueList,
    description:
      "What the started processes have filled in, by template field (ids as in `GET /templates/{templateId}`), e.g. always the same server. Other fields start with the template's default value. Replaces all values; an empty list removes them.",
  },
} as const;

const schemas: Record<string, JsonSchema> = {
  User: {
    type: "object",
    description: "Public profile of a user.",
    required: ["id", "userName", "displayName"],
    properties: {
      id: idSchema,
      userName: { type: "string" },
      displayName: nullable({ type: "string" }),
    },
  },
  Me: {
    type: "object",
    required: ["id", "userName", "displayName", "role"],
    properties: {
      id: idSchema,
      userName: { type: "string" },
      displayName: nullable({ type: "string" }),
      role: {
        type: "string",
        enum: ["ADMINISTRATOR", "OPERATOR", "USER"],
        description: "Global role.",
      },
    },
  },
  Team: {
    type: "object",
    required: [
      "id",
      "name",
      "description",
      "personal",
      "createdAt",
      "memberCount",
      "role",
    ],
    properties: {
      id: idSchema,
      name: { type: "string" },
      description: nullable({ type: "string" }),
      personal: {
        type: "boolean",
        description: "Personal area of a single user.",
      },
      createdAt: dateTime,
      memberCount: { type: "integer" },
      role: {
        type: "string",
        enum: ["OWNER", "ADMINISTRATOR", "MEMBER"],
        description: "Your role in the team.",
      },
    },
  },
  TeamMember: {
    type: "object",
    required: ["user", "role", "joinedAt"],
    properties: {
      user: ref("User"),
      role: { type: "string", enum: ["OWNER", "ADMINISTRATOR", "MEMBER"] },
      joinedAt: dateTime,
    },
  },
  Progress: {
    type: "object",
    required: ["total", "completed"],
    properties: {
      total: { type: "integer" },
      completed: { type: "integer" },
    },
  },
  Project: {
    type: "object",
    required: [
      "id",
      "teamId",
      "name",
      "description",
      "status",
      "createdById",
      "progress",
    ],
    properties: {
      id: idSchema,
      teamId: idSchema,
      name: { type: "string" },
      description: nullable({ type: "string" }),
      status: state,
      createdById: nullable(idSchema),
      progress: ref("Progress"),
    },
  },
  ProjectDetail: {
    allOf: [
      ref("Project"),
      {
        type: "object",
        required: ["statuses"],
        properties: {
          statuses: {
            type: "array",
            items: ref("Status"),
            description: "Ordered as on the board.",
          },
        },
      },
    ],
  },
  Status: {
    type: "object",
    required: ["id", "name", "color", "order", "done"],
    properties: {
      id: idSchema,
      name: { type: "string" },
      color: { type: "string", enum: [...PROJECT_STATUS_COLORS] },
      order: { type: "integer" },
      done: {
        type: "boolean",
        description: "Tasks in this status count as completed.",
      },
    },
  },
  Task: {
    type: "object",
    required: [
      "id",
      "projectId",
      "title",
      "description",
      "completed",
      "status",
      "assignee",
      "dueDate",
      "trackedMinutes",
      "createdAt",
      "updatedAt",
    ],
    properties: {
      id: idSchema,
      projectId: idSchema,
      title: { type: "string" },
      description: nullable({ type: "string" }),
      completed: {
        type: "boolean",
        description: "Whether the task's status is a done status.",
      },
      status: nullable(ref("Status")),
      assignee: nullable(ref("User")),
      dueDate: nullable({ type: "string", format: "date" }),
      trackedMinutes: {
        type: "integer",
        minimum: 0,
        description: "Sum of the task's time entries, in minutes.",
      },
      createdAt: dateTime,
      updatedAt: dateTime,
    },
  },
  TimeEntry: {
    type: "object",
    required: [
      "id",
      "taskId",
      "user",
      "date",
      "minutes",
      "note",
      "createdAt",
      "updatedAt",
    ],
    properties: {
      id: idSchema,
      taskId: idSchema,
      user: {
        ...nullable(ref("User")),
        description: "Who spent the time.",
      },
      date: {
        type: "string",
        format: "date",
        description: "Day the work was done.",
      },
      minutes: { type: "integer", minimum: 1, maximum: TIME_ENTRY_MINUTES_MAX },
      note: nullable({ type: "string" }),
      createdAt: dateTime,
      updatedAt: dateTime,
    },
  },
  Template: {
    type: "object",
    required: [
      "id",
      "teamId",
      "name",
      "description",
      "needsSignature",
      "active",
      "createdAt",
      "createdBy",
    ],
    properties: {
      id: idSchema,
      teamId: idSchema,
      name: { type: "string" },
      description: nullable({ type: "string" }),
      needsSignature: { type: "boolean" },
      active: {
        type: "boolean",
        description:
          "Deactivated templates (false) start no new processes, schedules or projects; their existing processes stay.",
      },
      createdAt: dateTime,
      createdBy: nullable(ref("User")),
    },
  },
  TemplateDetail: {
    allOf: [
      ref("Template"),
      {
        type: "object",
        required: ["tasks", "fields"],
        properties: {
          tasks: { type: "array", items: ref("TemplateTask") },
          fields: { type: "array", items: ref("TemplateField") },
        },
      },
    ],
  },
  TemplateTask: {
    type: "object",
    required: [
      "id",
      "title",
      "description",
      "order",
      "condition",
      "assignee",
      "dueAfterDays",
    ],
    properties: {
      id: idSchema,
      title: { type: "string" },
      description: {
        type: "string",
        description:
          "Instructions, with line breaks. May contain links and commands in backticks, which the web interface formats.",
      },
      order: { type: "integer" },
      condition: {
        ...nullable({
          type: "object",
          required: ["fieldId", "values"],
          properties: {
            fieldId: idSchema,
            values: { type: "array", items: { type: "string" } },
          },
        }),
        description:
          "The task only applies while the SELECT field `fieldId` has one of `values`; `null` if it always applies.",
      },
      assignee: {
        ...nullable(ref("User")),
        description: "Who takes care of the task in new processes.",
      },
      dueAfterDays: {
        ...nullable({
          type: "integer",
          minimum: 0,
          maximum: DUE_AFTER_DAYS_MAX,
        }),
        description:
          "Due date of the task in new processes, in days after their start.",
      },
    },
  },
  TemplateField: {
    type: "object",
    required: [
      "id",
      "label",
      "placeholder",
      "type",
      "options",
      "required",
      "defaultValue",
      "order",
    ],
    properties: {
      id: idSchema,
      label: { type: "string" },
      placeholder: nullable({ type: "string" }),
      type: fieldType,
      options: {
        ...nullable({ type: "array", items: { type: "string" } }),
        description: "SELECT only: the choices.",
      },
      required: {
        type: "boolean",
        description:
          "Whether the field has to be filled before a process can be completed.",
      },
      defaultValue: {
        ...nullable({ type: "string" }),
        description: "Value the field starts with in new processes.",
      },
      order: { type: "integer" },
    },
  },
  Process: {
    type: "object",
    required: [
      "id",
      "teamId",
      "template",
      "status",
      "createdAt",
      "closedAt",
      "cancelReason",
      "createdBy",
      "assignee",
      "dueDate",
      "scheduleId",
      "progress",
    ],
    properties: {
      id: idSchema,
      teamId: idSchema,
      template: {
        type: "object",
        required: ["id", "name"],
        properties: { id: idSchema, name: { type: "string" } },
      },
      status: processState,
      createdAt: dateTime,
      closedAt: {
        ...nullable(dateTime),
        description: "When the process was completed or cancelled.",
      },
      cancelReason: {
        ...nullable({ type: "string" }),
        description: "Why the process was cancelled; `null` otherwise.",
      },
      createdBy: nullable(ref("User")),
      assignee: {
        ...nullable(ref("User")),
        description: "Team member responsible for the process.",
      },
      dueDate: {
        ...nullable(day),
        description: "Day the process should be completed by.",
      },
      scheduleId: {
        ...nullable(idSchema),
        description:
          "The schedule that started the process; `null` if it was started by hand.",
      },
      progress: {
        ...ref("Progress"),
        description:
          "Counts only tasks that apply; tasks marked as not applicable count as completed.",
      },
    },
  },
  ProcessDetail: {
    allOf: [
      ref("Process"),
      {
        type: "object",
        required: [
          "closedBy",
          "tasks",
          "fields",
          "signature",
          "templateChanged",
        ],
        properties: {
          closedBy: {
            ...nullable(ref("User")),
            description: "Who completed or cancelled the process.",
          },
          templateChanged: {
            type: "boolean",
            description:
              "The template has changed since the process was started. A process keeps the fields and tasks it was started with; it can be updated to the current template in the web interface.",
          },
          template: {
            type: "object",
            required: ["id", "name", "description"],
            properties: {
              id: idSchema,
              name: { type: "string" },
              description: nullable({ type: "string" }),
            },
          },
          tasks: { type: "array", items: ref("ProcessTask") },
          fields: { type: "array", items: ref("ProcessField") },
          signature: {
            type: "object",
            required: [
              "required",
              "signed",
              "signerName",
              "signedAt",
              "signedBy",
              "changedAfterSigning",
            ],
            properties: {
              required: { type: "boolean" },
              signed: { type: "boolean" },
              signerName: {
                ...nullable({ type: "string" }),
                description: "Name the signer gave.",
              },
              signedAt: nullable(dateTime),
              signedBy: {
                ...nullable(ref("User")),
                description: "User whose account was used for signing.",
              },
              changedAfterSigning: {
                ...nullable(dateTime),
                description:
                  "When a field value was last changed after signing; `null` if none was.",
              },
            },
            description:
              "Signatures can only be given in the web interface; the image is not exposed.",
          },
        },
      },
    ],
  },
  ProcessTask: {
    type: "object",
    required: [
      "id",
      "title",
      "description",
      "order",
      "completed",
      "status",
      "applicable",
      "assignee",
      "dueDate",
      "note",
      "completedAt",
      "completedBy",
      "updatedAt",
    ],
    properties: {
      id: idSchema,
      title: { type: "string" },
      description: {
        type: "string",
        description:
          "Instructions, with line breaks. May contain links and commands in backticks, which the web interface formats.",
      },
      order: { type: "integer" },
      completed: { type: "boolean" },
      status: {
        type: "string",
        enum: ["OPEN", "COMPLETED", "SKIPPED"],
        description: "SKIPPED = marked as not applicable.",
      },
      applicable: {
        type: "boolean",
        description:
          "`false` for a conditional task whose condition (a value of a choice field) is not met. Such tasks do not block completing the process.",
      },
      assignee: {
        ...nullable(ref("User")),
        description:
          "Team member who takes care of the task; `null` leaves it to the assignee of the process.",
      },
      dueDate: {
        ...nullable(day),
        description: "Day the task should be done by.",
      },
      note: nullable({ type: "string" }),
      completedAt: {
        ...nullable(dateTime),
        description: "When the task was completed or marked as not applicable.",
      },
      completedBy: nullable(ref("User")),
      updatedAt: dateTime,
    },
  },
  ProcessField: {
    type: "object",
    required: [
      "id",
      "label",
      "placeholder",
      "type",
      "options",
      "required",
      "order",
      "value",
      "updatedAt",
    ],
    properties: {
      id: idSchema,
      label: { type: "string" },
      placeholder: nullable({ type: "string" }),
      type: fieldType,
      options: {
        ...nullable({ type: "array", items: { type: "string" } }),
        description: "SELECT only: the choices.",
      },
      required: {
        type: "boolean",
        description:
          "Whether the field has to be filled before the process can be completed.",
      },
      order: { type: "integer" },
      value: { type: "string", description: "Empty until filled in." },
      updatedAt: dateTime,
    },
  },
  ProcessEvent: {
    type: "object",
    required: [
      "id",
      "type",
      "createdAt",
      "user",
      "targetId",
      "targetName",
      "oldValue",
      "newValue",
    ],
    properties: {
      id: idSchema,
      type: { type: "string", enum: [...PROCESS_EVENT_TYPES] },
      createdAt: dateTime,
      user: {
        ...nullable(ref("User")),
        description: "Who did it; `null` for a schedule or if it is not known.",
      },
      targetId: {
        ...nullable(idSchema),
        description: "Id of the task or field the entry is about.",
      },
      targetName: {
        ...nullable({ type: "string" }),
        description: "Title of the task or label of the field at that time.",
      },
      oldValue: {
        ...nullable({ type: "string" }),
        description:
          "What a value, note, assignee (by name) or due date was before; `null` if it was empty.",
      },
      newValue: {
        ...nullable({ type: "string" }),
        description:
          "What it was changed to. For SIGNED the name of the signer, for CANCELLED the reason.",
      },
    },
  },
  Schedule: {
    type: "object",
    required: [
      "id",
      "templateId",
      "frequency",
      "interval",
      "weekday",
      "dayOfMonth",
      "month",
      "startDate",
      "active",
      "nextRunOn",
      "lastRunAt",
      "lastProcess",
      "assignee",
      "dueAfterDays",
      "values",
      "createdBy",
      "createdAt",
      "updatedAt",
    ],
    properties: {
      id: idSchema,
      templateId: idSchema,
      ...scheduleRuleProperties,
      startDate: {
        type: "string",
        format: "date",
        description:
          "First day the schedule may run; intervals count from here.",
      },
      active: {
        type: "boolean",
        description: "Paused schedules start no processes.",
      },
      nextRunOn: {
        type: "string",
        format: "date",
        description: "Day the next process starts, if the schedule is active.",
      },
      lastRunAt: {
        ...nullable(dateTime),
        description: "When the schedule last started a process.",
      },
      lastProcess: {
        ...nullable({
          type: "object",
          required: ["id", "status", "createdAt"],
          properties: {
            id: idSchema,
            status: processState,
            createdAt: dateTime,
          },
        }),
        description: "The process the schedule started last.",
      },
      ...scheduleProcessProperties,
      values: {
        type: "array",
        items: {
          type: "object",
          required: ["fieldId", "label", "value"],
          properties: {
            fieldId: idSchema,
            label: { type: "string" },
            value: { type: "string" },
          },
        },
        description:
          "What the started processes have filled in; other fields start with the template's default value.",
      },
      createdBy: nullable(ref("User")),
      createdAt: dateTime,
      updatedAt: dateTime,
    },
  },
  CreateSchedule: {
    type: "object",
    additionalProperties: false,
    required: ["frequency"],
    description:
      "`weekday` is required for WEEKLY, `dayOfMonth` for MONTHLY, `month` and `dayOfMonth` for YEARLY. Fields the frequency does not use are ignored.",
    properties: {
      ...scheduleRuleProperties,
      interval: { ...scheduleRuleProperties.interval, default: 1 },
      startDate: {
        type: "string",
        format: "date",
        description:
          "First day the schedule may run, YYYY-MM-DD. Defaults to today.",
      },
      active: {
        type: "boolean",
        default: true,
        description: "`false` creates the schedule paused.",
      },
      ...scheduleProcessInputProperties,
    },
  },
  UpdateSchedule: {
    type: "object",
    additionalProperties: false,
    minProperties: 1,
    description:
      "Only the given fields change; the resulting rule has to be complete (e.g. switching to WEEKLY needs a `weekday`). A changed rule moves `nextRunOn` to its next day from today on. Resuming (`active: true`) does not catch up on the days the schedule was paused.",
    properties: {
      ...scheduleRuleProperties,
      startDate: { type: "string", format: "date" },
      active: { type: "boolean" },
      ...scheduleProcessInputProperties,
    },
  },
  CreateProject: {
    type: "object",
    additionalProperties: false,
    required: ["name"],
    properties: {
      name: { type: "string", minLength: 1, maxLength: NAME_MAX },
      description: nullable({ type: "string", maxLength: DESCRIPTION_MAX }),
      templateId: {
        ...nullable(idSchema),
        description:
          "A process template of the same team. Its steps become open tasks of the project.",
      },
    },
  },
  UpdateState: {
    type: "object",
    additionalProperties: false,
    required: ["status"],
    properties: { status: state },
  },
  CreateTask: {
    type: "object",
    additionalProperties: false,
    required: ["title"],
    properties: {
      title: { type: "string", minLength: 1, maxLength: TASK_MAX },
      description: nullable({
        type: "string",
        maxLength: TASK_DESCRIPTION_MAX,
        description: "Multi-line text; line breaks are kept.",
      }),
      statusId: {
        ...idSchema,
        description:
          "A status of the project. Defaults to the first open status.",
      },
      assigneeId: nullable({
        ...idSchema,
        description: "A member of the project's team.",
      }),
      dueDate: nullable({
        type: "string",
        format: "date",
        description: "Calendar day, YYYY-MM-DD.",
      }),
    },
  },
  UpdateTask: {
    type: "object",
    additionalProperties: false,
    minProperties: 1,
    description:
      "Only the given fields change. `null` clears description, assignee or due date.",
    properties: {
      title: { type: "string", minLength: 1, maxLength: TASK_MAX },
      description: nullable({
        type: "string",
        maxLength: TASK_DESCRIPTION_MAX,
      }),
      statusId: idSchema,
      assigneeId: nullable(idSchema),
      dueDate: nullable({ type: "string", format: "date" }),
    },
  },
  CreateTimeEntry: {
    type: "object",
    additionalProperties: false,
    required: ["minutes", "date"],
    properties: {
      minutes: {
        type: "integer",
        minimum: 1,
        maximum: TIME_ENTRY_MINUTES_MAX,
        description: "Duration in whole minutes, at most one day.",
      },
      date: {
        type: "string",
        format: "date",
        description: "Day the work was done, YYYY-MM-DD.",
      },
      note: nullable({ type: "string", maxLength: TIME_ENTRY_NOTE_MAX }),
    },
  },
  UpdateTimeEntry: {
    type: "object",
    additionalProperties: false,
    minProperties: 1,
    description: "Only the given fields change. `null` clears the note.",
    properties: {
      minutes: { type: "integer", minimum: 1, maximum: TIME_ENTRY_MINUTES_MAX },
      date: { type: "string", format: "date" },
      note: nullable({ type: "string", maxLength: TIME_ENTRY_NOTE_MAX }),
    },
  },
  CreateStatus: {
    type: "object",
    additionalProperties: false,
    required: ["name", "color", "done"],
    properties: {
      name: { type: "string", minLength: 1, maxLength: STATUS_NAME_MAX },
      color: { type: "string", enum: [...PROJECT_STATUS_COLORS] },
      done: { type: "boolean" },
    },
  },
  UpdateStatus: {
    type: "object",
    additionalProperties: false,
    minProperties: 1,
    properties: {
      name: { type: "string", minLength: 1, maxLength: STATUS_NAME_MAX },
      color: { type: "string", enum: [...PROJECT_STATUS_COLORS] },
      done: {
        type: "boolean",
        description:
          "Changing it also changes `completed` of the status' tasks.",
      },
    },
  },
  CreateProcess: {
    type: "object",
    additionalProperties: false,
    required: ["templateId"],
    properties: {
      templateId: {
        ...idSchema,
        description: "A template of the same team.",
      },
      assigneeId: {
        ...nullable(idSchema),
        description: "A member of the team.",
      },
      dueDate: {
        ...nullable(day),
        description: "Calendar day, YYYY-MM-DD.",
      },
      values: {
        ...fieldValueList,
        description:
          "Start values by template field (ids as in `GET /templates/{templateId}`). Other fields start with the template's default value.",
      },
    },
  },
  UpdateProcess: {
    type: "object",
    additionalProperties: false,
    minProperties: 1,
    description:
      "Only the given fields change. Assignee and due date can only be changed while the process is open (or together with `status: OPEN`). If one of the changes fails, none of them is saved.",
    properties: {
      status: processState,
      cancelReason: {
        type: "string",
        minLength: 1,
        maxLength: CANCEL_REASON_MAX,
        description:
          "Why the process is cancelled. Required with `status: CANCELLED`, not allowed otherwise.",
      },
      assigneeId: {
        ...nullable(idSchema),
        description: "A member of the team; `null` removes the assignee.",
      },
      dueDate: {
        ...nullable(day),
        description: "Calendar day, YYYY-MM-DD; `null` removes it.",
      },
    },
  },
  UpdateProcessTask: {
    type: "object",
    additionalProperties: false,
    minProperties: 1,
    description:
      "Only the given fields change. Give `completed` or `status`, not both.",
    properties: {
      completed: {
        type: "boolean",
        description: "`true` completes the task, `false` reopens it.",
      },
      status: {
        type: "string",
        enum: ["OPEN", "COMPLETED", "SKIPPED"],
        description: "SKIPPED marks the task as not applicable.",
      },
      note: {
        ...nullable({ type: "string", maxLength: STEP_NOTE_MAX }),
        description: "`null` or an empty text removes the note.",
      },
      assigneeId: {
        ...nullable(idSchema),
        description: "A member of the team; `null` removes the assignee.",
      },
      dueDate: {
        ...nullable(day),
        description: "Calendar day, YYYY-MM-DD; `null` removes it.",
      },
    },
  },
  UpdateProcessField: {
    type: "object",
    additionalProperties: false,
    required: ["value"],
    properties: {
      value: { type: "string", maxLength: FIELD_VALUE_MAX },
    },
  },
  Error: {
    type: "object",
    required: ["error"],
    properties: {
      error: {
        type: "object",
        required: ["code", "message"],
        properties: {
          code: {
            type: "string",
            enum: [
              "BAD_REQUEST",
              "VALIDATION_ERROR",
              "INVALID_JSON",
              "UNAUTHORIZED",
              "FORBIDDEN",
              "NOT_FOUND",
              "METHOD_NOT_ALLOWED",
              "CONFLICT",
              "UNSUPPORTED_MEDIA_TYPE",
              "TOO_MANY_REQUESTS",
              "INTERNAL_SERVER_ERROR",
            ],
          },
          message: { type: "string" },
          issues: {
            type: "array",
            description: "Only for VALIDATION_ERROR.",
            items: {
              type: "object",
              required: ["path", "message"],
              properties: {
                path: {
                  type: "string",
                  description: 'e.g. "body.title" or "query.limit"',
                },
                message: { type: "string" },
              },
            },
          },
        },
      },
    },
  },
};

// ---------------------------------------------------------------------------
// examples

const exampleUser = { id: 4, userName: "j.doe", displayName: "Jane Doe" };
const exampleStatuses = [
  { id: 31, name: "Open", color: "gray", order: 0, done: false },
  { id: 32, name: "In progress", color: "blue", order: 1, done: false },
  { id: 33, name: "Done", color: "green", order: 2, done: true },
];
const exampleProject = {
  id: 12,
  teamId: 3,
  name: "Office move",
  description: "Move to the new building in March.",
  status: "OPEN",
  createdById: 4,
  progress: { total: 8, completed: 3 },
};
const exampleTask = {
  id: 140,
  projectId: 12,
  title: "Order moving boxes",
  description: "60 boxes, delivered to the 2nd floor.",
  completed: false,
  status: exampleStatuses[0],
  assignee: exampleUser,
  dueDate: "2027-02-15",
  trackedMinutes: 90,
  createdAt: "2026-12-13T09:30:00.000Z",
  updatedAt: "2026-12-13T09:30:00.000Z",
};
const exampleTimeEntry = {
  id: 610,
  taskId: 140,
  user: exampleUser,
  date: "2026-12-14",
  minutes: 90,
  note: "Compared offers from three suppliers.",
  createdAt: "2026-12-14T15:10:00.000Z",
  updatedAt: "2026-12-14T15:10:00.000Z",
};
const exampleProcess = {
  id: 57,
  teamId: 3,
  template: { id: 9, name: "Laptop setup" },
  status: "OPEN",
  createdAt: "2026-12-12T08:00:00.000Z",
  closedAt: null,
  cancelReason: null,
  createdBy: exampleUser,
  assignee: exampleUser,
  dueDate: "2026-12-18",
  scheduleId: null,
  progress: { total: 2, completed: 1 },
};
const exampleSchedule = {
  id: 15,
  templateId: 9,
  frequency: "MONTHLY",
  interval: 1,
  weekday: null,
  dayOfMonth: 1,
  month: null,
  startDate: "2026-12-13",
  active: true,
  nextRunOn: "2027-01-01",
  lastRunAt: null,
  lastProcess: null,
  assignee: exampleUser,
  dueAfterDays: 7,
  values: [{ fieldId: 21, label: "Serial number", value: "5CG1234XYZ" }],
  createdBy: exampleUser,
  createdAt: "2026-12-13T10:00:00.000Z",
  updatedAt: "2026-12-13T10:00:00.000Z",
};
const exampleProcessTask = {
  id: 801,
  title: "Install operating system",
  description: "Use the current company image.",
  order: 0,
  completed: true,
  status: "COMPLETED",
  applicable: true,
  assignee: exampleUser,
  dueDate: "2026-12-14",
  note: "Image 2026-11",
  completedAt: "2026-12-12T08:20:00.000Z",
  completedBy: exampleUser,
  updatedAt: "2026-12-12T08:20:00.000Z",
};
const exampleProcessField = {
  id: 402,
  label: "Serial number",
  placeholder: "e.g. 5CG1234XYZ",
  type: "TEXT",
  options: null,
  required: true,
  order: 0,
  value: "5CG1234XYZ",
  updatedAt: "2026-12-12T08:05:00.000Z",
};
const exampleProcessDetail = {
  ...exampleProcess,
  closedBy: null,
  template: {
    id: 9,
    name: "Laptop setup",
    description: "Prepare a laptop for a new colleague.",
  },
  templateChanged: false,
  tasks: [
    exampleProcessTask,
    {
      id: 802,
      title: "Join the domain",
      description: "",
      order: 1,
      completed: false,
      status: "OPEN",
      applicable: true,
      assignee: null,
      dueDate: null,
      note: null,
      completedAt: null,
      completedBy: null,
      updatedAt: "2026-12-12T08:00:00.000Z",
    },
  ],
  fields: [exampleProcessField],
  signature: {
    required: false,
    signed: false,
    signerName: null,
    signedAt: null,
    signedBy: null,
    changedAfterSigning: null,
  },
};
const exampleTemplate = {
  id: 9,
  teamId: 3,
  name: "Laptop setup",
  description: "Prepare a laptop for a new colleague.",
  needsSignature: false,
  active: true,
  createdAt: "2026-02-01T10:00:00.000Z",
  createdBy: exampleUser,
};

// ---------------------------------------------------------------------------
// parameters

const pathId = (name: string, what: string, example: number): ApiParameter => ({
  name,
  in: "path",
  required: true,
  description: `Id of the ${what}.`,
  schema: idSchema,
  example,
});

const teamId = pathId("teamId", "team", 3);
const projectId = pathId("projectId", "project", 12);
const taskId = pathId("taskId", "task", 140);
const statusId = pathId("statusId", "status", 34);
const timeEntryId = pathId("timeEntryId", "time entry", 610);
const processId = pathId("processId", "process", 57);
const templateId = pathId("templateId", "template", 9);
const scheduleId = pathId("scheduleId", "schedule", 15);

const limitParameter: ApiParameter = {
  name: "limit",
  in: "query",
  description: "Page size.",
  schema: { type: "integer", minimum: 1, maximum: 100, default: 50 },
};
const cursorParameter: ApiParameter = {
  name: "cursor",
  in: "query",
  description: "`nextCursor` of the previous page.",
  schema: idSchema,
};

// ---------------------------------------------------------------------------
// endpoints

export const API_ENDPOINTS: ApiEndpoint[] = [
  {
    method: "GET",
    path: "/me",
    tag: "Account",
    operationId: "getMe",
    summary: "Get the current user",
    description:
      "Returns the user the API key belongs to. Handy to check that a key works.",
    response: {
      status: 200,
      description: "The user.",
      schema: "Me",
      example: { ...exampleUser, role: "USER" },
    },
    errors: [],
  },

  {
    method: "GET",
    path: "/teams",
    tag: "Teams",
    operationId: "listTeams",
    summary: "List your teams",
    description: "All teams you are a member of, including your personal area.",
    response: {
      status: 200,
      description: "The teams.",
      schema: "Team",
      list: true,
      example: [
        {
          id: 3,
          name: "IT",
          description: "Workplace and infrastructure",
          personal: false,
          createdAt: "2026-01-10T12:00:00.000Z",
          memberCount: 6,
          role: "MEMBER",
        },
      ],
    },
    errors: [],
  },
  {
    method: "GET",
    path: "/teams/{teamId}",
    tag: "Teams",
    operationId: "getTeam",
    summary: "Get a team",
    parameters: [teamId],
    response: {
      status: 200,
      description: "The team.",
      schema: "Team",
      example: {
        id: 3,
        name: "IT",
        description: "Workplace and infrastructure",
        personal: false,
        createdAt: "2026-01-10T12:00:00.000Z",
        memberCount: 6,
        role: "MEMBER",
      },
    },
    errors: [403, 404],
  },
  {
    method: "GET",
    path: "/teams/{teamId}/members",
    tag: "Teams",
    operationId: "listTeamMembers",
    summary: "List the members of a team",
    description:
      "Use the user ids as `assigneeId` when creating or updating project tasks.",
    parameters: [teamId],
    response: {
      status: 200,
      description: "The members.",
      schema: "TeamMember",
      list: true,
      example: [
        {
          user: exampleUser,
          role: "OWNER",
          joinedAt: "2026-01-10T12:00:00.000Z",
        },
      ],
    },
    errors: [403, 404],
  },

  {
    method: "GET",
    path: "/teams/{teamId}/projects",
    tag: "Projects",
    operationId: "listProjects",
    summary: "List the projects of a team",
    description: "By default only open projects, ordered by id.",
    parameters: [
      teamId,
      {
        name: "includeCompleted",
        in: "query",
        description: "Also return completed projects.",
        schema: { type: "boolean", default: false },
      },
    ],
    response: {
      status: 200,
      description: "The projects.",
      schema: "Project",
      list: true,
      example: [exampleProject],
    },
    errors: [400, 403, 404],
  },
  {
    method: "POST",
    path: "/teams/{teamId}/projects",
    tag: "Projects",
    operationId: "createProject",
    summary: "Create a project",
    description:
      'The project starts with the default statuses "Open", "In progress" and "Done" (named in the language of the `Accept-Language` header, English or German). With a `templateId`, the steps of that process template become the project\'s first tasks; a deactivated template fails with 409.',
    parameters: [teamId],
    requestBody: {
      schema: "CreateProject",
      example: {
        name: "Office move",
        description: "Move to the new building in March.",
      },
    },
    response: {
      status: 201,
      description: "The created project.",
      schema: "ProjectDetail",
      example: {
        ...exampleProject,
        progress: { total: 0, completed: 0 },
        statuses: exampleStatuses,
      },
    },
    errors: [400, 403, 404, 409],
  },
  {
    method: "GET",
    path: "/projects/{projectId}",
    tag: "Projects",
    operationId: "getProject",
    summary: "Get a project",
    description: "Includes the project's statuses.",
    parameters: [projectId],
    response: {
      status: 200,
      description: "The project.",
      schema: "ProjectDetail",
      example: { ...exampleProject, statuses: exampleStatuses },
    },
    errors: [403, 404],
  },
  {
    method: "PATCH",
    path: "/projects/{projectId}",
    tag: "Projects",
    operationId: "updateProject",
    summary: "Complete or reopen a project",
    description:
      "A project can only be completed when all of its tasks are completed (409 otherwise). A completed project is read-only until it is reopened.",
    parameters: [projectId],
    requestBody: { schema: "UpdateState", example: { status: "COMPLETED" } },
    response: {
      status: 200,
      description: "The updated project.",
      schema: "ProjectDetail",
      example: {
        ...exampleProject,
        status: "COMPLETED",
        progress: { total: 8, completed: 8 },
        statuses: exampleStatuses,
      },
    },
    errors: [400, 403, 404, 409],
  },

  {
    method: "GET",
    path: "/projects/{projectId}/tasks",
    tag: "Project tasks",
    operationId: "listTasks",
    summary: "List the tasks of a project",
    description: "Ordered by id. The filters can be combined.",
    parameters: [
      projectId,
      {
        name: "completed",
        in: "query",
        description: "Only completed (`true`) or only open (`false`) tasks.",
        schema: { type: "boolean" },
      },
      {
        name: "statusId",
        in: "query",
        description: "Only tasks in this status.",
        schema: idSchema,
      },
      {
        name: "assigneeId",
        in: "query",
        description: "Only tasks of this user, or `none` for unassigned tasks.",
        schema: { anyOf: [idSchema, { type: "string", enum: ["none"] }] },
      },
    ],
    response: {
      status: 200,
      description: "The tasks.",
      schema: "Task",
      list: true,
      example: [exampleTask],
    },
    errors: [400, 403, 404],
  },
  {
    method: "POST",
    path: "/projects/{projectId}/tasks",
    tag: "Project tasks",
    operationId: "createTask",
    summary: "Create a task",
    description:
      "Only `title` is required. Without `statusId` the task starts in the project's first open status.",
    parameters: [projectId],
    requestBody: {
      schema: "CreateTask",
      example: {
        title: "Order moving boxes",
        description: "60 boxes, delivered to the 2nd floor.",
        assigneeId: 4,
        dueDate: "2027-02-15",
      },
    },
    response: {
      status: 201,
      description: "The created task.",
      schema: "Task",
      example: exampleTask,
    },
    errors: [400, 403, 404, 409],
  },
  {
    method: "GET",
    path: "/tasks/{taskId}",
    tag: "Project tasks",
    operationId: "getTask",
    summary: "Get a task",
    parameters: [taskId],
    response: {
      status: 200,
      description: "The task.",
      schema: "Task",
      example: exampleTask,
    },
    errors: [403, 404],
  },
  {
    method: "PATCH",
    path: "/tasks/{taskId}",
    tag: "Project tasks",
    operationId: "updateTask",
    summary: "Update a task",
    description:
      "Changes only the given fields. Moving a task to a done status completes it.",
    parameters: [taskId],
    requestBody: {
      schema: "UpdateTask",
      example: { statusId: 32, assigneeId: null },
    },
    response: {
      status: 200,
      description: "The updated task.",
      schema: "Task",
      example: { ...exampleTask, status: exampleStatuses[1], assignee: null },
    },
    errors: [400, 403, 404, 409],
  },
  {
    method: "POST",
    path: "/tasks/{taskId}/complete",
    tag: "Project tasks",
    operationId: "completeTask",
    summary: "Complete a task",
    description:
      "Moves the task to the project's first done status, like ticking it off in the web interface. No request body.",
    parameters: [taskId],
    response: {
      status: 200,
      description: "The updated task.",
      schema: "Task",
      example: { ...exampleTask, completed: true, status: exampleStatuses[2] },
    },
    errors: [403, 404, 409],
  },
  {
    method: "POST",
    path: "/tasks/{taskId}/reopen",
    tag: "Project tasks",
    operationId: "reopenTask",
    summary: "Reopen a task",
    description:
      "Moves the task back to the project's first open status. No request body.",
    parameters: [taskId],
    response: {
      status: 200,
      description: "The updated task.",
      schema: "Task",
      example: exampleTask,
    },
    errors: [403, 404, 409],
  },
  {
    method: "DELETE",
    path: "/tasks/{taskId}",
    tag: "Project tasks",
    operationId: "deleteTask",
    summary: "Delete a task",
    parameters: [taskId],
    response: { status: 204, description: "The task was deleted." },
    errors: [403, 404, 409],
  },

  {
    method: "GET",
    path: "/tasks/{taskId}/time-entries",
    tag: "Time entries",
    operationId: "listTimeEntries",
    summary: "List the time entries of a task",
    description: "Newest day first.",
    parameters: [taskId],
    response: {
      status: 200,
      description: "The time entries.",
      schema: "TimeEntry",
      list: true,
      example: [exampleTimeEntry],
    },
    errors: [403, 404],
  },
  {
    method: "POST",
    path: "/tasks/{taskId}/time-entries",
    tag: "Time entries",
    operationId: "createTimeEntry",
    summary: "Book time on a task",
    description:
      "Books time for the key's user. The task's `trackedMinutes` grows by `minutes`.",
    parameters: [taskId],
    requestBody: {
      schema: "CreateTimeEntry",
      example: {
        minutes: 90,
        date: "2026-12-14",
        note: "Compared offers from three suppliers.",
      },
    },
    response: {
      status: 201,
      description: "The created time entry.",
      schema: "TimeEntry",
      example: exampleTimeEntry,
    },
    errors: [400, 403, 404, 409],
  },
  {
    method: "PATCH",
    path: "/time-entries/{timeEntryId}",
    tag: "Time entries",
    operationId: "updateTimeEntry",
    summary: "Update a time entry",
    description:
      "Changes only the given fields. Only the author or a team administrator may change an entry (403 otherwise).",
    parameters: [timeEntryId],
    requestBody: { schema: "UpdateTimeEntry", example: { minutes: 120 } },
    response: {
      status: 200,
      description: "The updated time entry.",
      schema: "TimeEntry",
      example: { ...exampleTimeEntry, minutes: 120 },
    },
    errors: [400, 403, 404, 409],
  },
  {
    method: "DELETE",
    path: "/time-entries/{timeEntryId}",
    tag: "Time entries",
    operationId: "deleteTimeEntry",
    summary: "Delete a time entry",
    description:
      "Only the author or a team administrator may delete an entry (403 otherwise).",
    parameters: [timeEntryId],
    response: { status: 204, description: "The time entry was deleted." },
    errors: [403, 404, 409],
  },

  {
    method: "GET",
    path: "/projects/{projectId}/statuses",
    tag: "Project statuses",
    operationId: "listStatuses",
    summary: "List the statuses of a project",
    description: "Ordered as on the board.",
    parameters: [projectId],
    response: {
      status: 200,
      description: "The statuses.",
      schema: "Status",
      list: true,
      example: exampleStatuses,
    },
    errors: [403, 404],
  },
  {
    method: "POST",
    path: "/projects/{projectId}/statuses",
    tag: "Project statuses",
    operationId: "createStatus",
    summary: "Create a status",
    description: "The status is added at the end of the board.",
    parameters: [projectId],
    requestBody: {
      schema: "CreateStatus",
      example: { name: "In review", color: "amber", done: false },
    },
    response: {
      status: 201,
      description: "The created status.",
      schema: "Status",
      example: {
        id: 34,
        name: "In review",
        color: "amber",
        order: 3,
        done: false,
      },
    },
    errors: [400, 403, 404, 409],
  },
  {
    method: "PATCH",
    path: "/statuses/{statusId}",
    tag: "Project statuses",
    operationId: "updateStatus",
    summary: "Update a status",
    description:
      "Changes only the given fields. Turning the last open or the last done status into the other kind is rejected with 409.",
    parameters: [statusId],
    requestBody: { schema: "UpdateStatus", example: { name: "Review" } },
    response: {
      status: 200,
      description: "The updated status.",
      schema: "Status",
      example: {
        id: 34,
        name: "Review",
        color: "amber",
        order: 3,
        done: false,
      },
    },
    errors: [400, 403, 404, 409],
  },
  {
    method: "DELETE",
    path: "/statuses/{statusId}",
    tag: "Project statuses",
    operationId: "deleteStatus",
    summary: "Delete a status",
    description:
      "Its tasks move to the first remaining status of the same kind (open or done). The last open and the last done status cannot be deleted (409).",
    parameters: [statusId],
    response: { status: 204, description: "The status was deleted." },
    errors: [403, 404, 409],
  },

  {
    method: "GET",
    path: "/teams/{teamId}/templates",
    tag: "Processes",
    operationId: "listTemplates",
    summary: "List the templates of a team",
    description:
      "Ordered by id, including deactivated templates (`active` is false), which no process can be started from.",
    parameters: [teamId],
    response: {
      status: 200,
      description: "The templates.",
      schema: "Template",
      list: true,
      example: [exampleTemplate],
    },
    errors: [403, 404],
  },
  {
    method: "GET",
    path: "/templates/{templateId}",
    tag: "Processes",
    operationId: "getTemplate",
    summary: "Get a template",
    description:
      "Includes its tasks and fields with their ids, e.g. to give start values when starting a process. Needs the team role ADMINISTRATOR or OWNER.",
    parameters: [templateId],
    response: {
      status: 200,
      description: "The template.",
      schema: "TemplateDetail",
      example: {
        ...exampleTemplate,
        tasks: [
          {
            id: 41,
            title: "Install operating system",
            description: "Use the current company image.",
            order: 0,
            condition: null,
            assignee: exampleUser,
            dueAfterDays: 2,
          },
        ],
        fields: [
          {
            id: 21,
            label: "Serial number",
            placeholder: "e.g. 5CG1234XYZ",
            type: "TEXT",
            options: null,
            required: true,
            defaultValue: null,
            order: 0,
          },
        ],
      },
    },
    errors: [403, 404],
  },
  {
    method: "GET",
    path: "/teams/{teamId}/processes",
    tag: "Processes",
    operationId: "listProcesses",
    summary: "List the processes of a team",
    description:
      "By default only open processes, ordered by id. The filters can be combined. Paginated: pass the returned `nextCursor` as `cursor` to get the next page. `nextCursor` is `null` on the last page.",
    parameters: [
      teamId,
      {
        name: "includeCompleted",
        in: "query",
        description:
          "Also return completed and cancelled processes. Has no effect together with `status`.",
        schema: { type: "boolean", default: false },
      },
      {
        name: "status",
        in: "query",
        description: "Only processes with this status.",
        schema: processState,
      },
      {
        name: "templateId",
        in: "query",
        description: "Only processes started from this template.",
        schema: idSchema,
      },
      {
        name: "assigneeId",
        in: "query",
        description:
          "Only processes of this assignee, or `none` for processes without one.",
        schema: { anyOf: [idSchema, { type: "string", enum: ["none"] }] },
      },
      {
        name: "startedFrom",
        in: "query",
        description:
          "Only processes started on or after this day (YYYY-MM-DD, in the server's time zone).",
        schema: day,
      },
      {
        name: "startedTo",
        in: "query",
        description:
          "Only processes started on or before this day (YYYY-MM-DD, in the server's time zone).",
        schema: day,
      },
      {
        name: "query",
        in: "query",
        description:
          "Only processes in which every word occurs, in the name of the template, a field value or the name of the assignee or of the person who started it.",
        schema: { type: "string", maxLength: SEARCH_QUERY_MAX },
      },
      limitParameter,
      cursorParameter,
    ],
    response: {
      status: 200,
      description: "A page of processes.",
      schema: "Process",
      list: true,
      paginated: true,
      example: [exampleProcess],
    },
    errors: [400, 403, 404],
  },
  {
    method: "POST",
    path: "/teams/{teamId}/processes",
    tag: "Processes",
    operationId: "createProcess",
    summary: "Start a process",
    description:
      "Creates a process from a template of the team, with all of its tasks open. A field starts with its value in `values`, else with the template's default value, else empty. Fails with 409 if the template is deactivated.",
    parameters: [teamId],
    requestBody: {
      schema: "CreateProcess",
      example: {
        templateId: 9,
        assigneeId: 4,
        dueDate: "2026-12-18",
        values: [{ fieldId: 21, value: "5CG1234XYZ" }],
      },
    },
    response: {
      status: 201,
      description: "The created process.",
      schema: "ProcessDetail",
      example: {
        ...exampleProcessDetail,
        progress: { total: 2, completed: 0 },
        tasks: exampleProcessDetail.tasks.map((task) => ({
          ...task,
          completed: false,
          status: "OPEN",
          note: null,
          completedAt: null,
          completedBy: null,
        })),
      },
    },
    errors: [400, 403, 404, 409],
  },
  {
    method: "GET",
    path: "/processes/{processId}",
    tag: "Processes",
    operationId: "getProcess",
    summary: "Get a process",
    description: "Includes its tasks and fields in template order.",
    parameters: [processId],
    response: {
      status: 200,
      description: "The process.",
      schema: "ProcessDetail",
      example: exampleProcessDetail,
    },
    errors: [403, 404],
  },
  {
    method: "PATCH",
    path: "/processes/{processId}",
    tag: "Processes",
    operationId: "updateProcess",
    summary: "Update, complete, cancel or reopen a process",
    description:
      "A process can only be completed when every task that applies is completed or not applicable, all required fields are filled and a required signature has been given (409 otherwise). An open process can also be cancelled, with a `cancelReason`. A completed or cancelled process is read-only until it is reopened.",
    parameters: [processId],
    requestBody: { schema: "UpdateProcess", example: { status: "COMPLETED" } },
    response: {
      status: 200,
      description: "The updated process.",
      schema: "ProcessDetail",
      example: {
        ...exampleProcessDetail,
        status: "COMPLETED",
        closedAt: "2026-12-12T09:00:00.000Z",
        closedBy: exampleUser,
        progress: { total: 2, completed: 2 },
        tasks: exampleProcessDetail.tasks.map((task) => ({
          ...task,
          completed: true,
          status: "COMPLETED",
        })),
      },
    },
    errors: [400, 403, 404, 409],
  },
  {
    method: "GET",
    path: "/processes/{processId}/history",
    tag: "Processes",
    operationId: "listProcessHistory",
    summary: "List what happened to a process",
    description:
      "Newest first and paginated like the list of processes: who started, completed, cancelled or signed the process and who changed which value, task, assignee or due date. Edits of the same value by the same user within a few minutes are one entry.",
    parameters: [processId, limitParameter, cursorParameter],
    response: {
      status: 200,
      description: "A page of entries.",
      schema: "ProcessEvent",
      list: true,
      paginated: true,
      example: [
        {
          id: 1204,
          type: "STEP_COMPLETED",
          createdAt: "2026-12-12T08:20:00.000Z",
          user: exampleUser,
          targetId: 801,
          targetName: "Install operating system",
          oldValue: null,
          newValue: null,
        },
        {
          id: 1203,
          type: "FIELD_CHANGED",
          createdAt: "2026-12-12T08:05:00.000Z",
          user: exampleUser,
          targetId: 402,
          targetName: "Serial number",
          oldValue: null,
          newValue: "5CG1234XYZ",
        },
      ],
    },
    errors: [400, 403, 404],
  },
  {
    method: "PATCH",
    path: "/processes/{processId}/tasks/{taskId}",
    tag: "Processes",
    operationId: "updateProcessTask",
    summary: "Update a process task",
    description:
      "Completes or reopens a task, marks it as not applicable, or changes its note, assignee or due date.",
    parameters: [processId, pathId("taskId", "process task", 801)],
    requestBody: { schema: "UpdateProcessTask", example: { completed: true } },
    response: {
      status: 200,
      description: "The updated task.",
      schema: "ProcessTask",
      example: exampleProcessTask,
    },
    errors: [400, 403, 404, 409],
  },
  {
    method: "PATCH",
    path: "/processes/{processId}/fields/{fieldId}",
    tag: "Processes",
    operationId: "updateProcessField",
    summary: "Fill in a process field",
    description:
      "The value is stored as text: numbers as digits, DATE fields as YYYY-MM-DD and SELECT fields as one of their `options`. An empty text clears the field.",
    parameters: [processId, pathId("fieldId", "process field", 402)],
    requestBody: {
      schema: "UpdateProcessField",
      example: { value: "5CG1234XYZ" },
    },
    response: {
      status: 200,
      description: "The updated field.",
      schema: "ProcessField",
      example: exampleProcessField,
    },
    errors: [400, 403, 404, 409],
  },

  {
    method: "GET",
    path: "/templates/{templateId}/schedules",
    tag: "Recurring processes",
    operationId: "listSchedules",
    summary: "List the schedules of a template",
    description: "Oldest first. Needs the team role ADMINISTRATOR or OWNER.",
    parameters: [templateId],
    response: {
      status: 200,
      description: "The schedules.",
      schema: "Schedule",
      list: true,
      example: [exampleSchedule],
    },
    errors: [403, 404],
  },
  {
    method: "POST",
    path: "/templates/{templateId}/schedules",
    tag: "Recurring processes",
    operationId: "createSchedule",
    summary: "Create a schedule",
    description:
      "If today is one of the schedule's days, the first process starts today. Deactivated templates get no new schedules (409), and their existing schedules wait until the template is activated again.",
    parameters: [templateId],
    requestBody: {
      schema: "CreateSchedule",
      example: {
        frequency: "MONTHLY",
        dayOfMonth: 1,
        assigneeId: 4,
        dueAfterDays: 7,
        values: [{ fieldId: 21, value: "5CG1234XYZ" }],
      },
    },
    response: {
      status: 201,
      description: "The created schedule.",
      schema: "Schedule",
      example: exampleSchedule,
    },
    errors: [400, 403, 404, 409],
  },
  {
    method: "GET",
    path: "/schedules/{scheduleId}",
    tag: "Recurring processes",
    operationId: "getSchedule",
    summary: "Get a schedule",
    parameters: [scheduleId],
    response: {
      status: 200,
      description: "The schedule.",
      schema: "Schedule",
      example: exampleSchedule,
    },
    errors: [403, 404],
  },
  {
    method: "PATCH",
    path: "/schedules/{scheduleId}",
    tag: "Recurring processes",
    operationId: "updateSchedule",
    summary: "Update, pause or resume a schedule",
    description: "Changes only the given fields.",
    parameters: [scheduleId],
    requestBody: { schema: "UpdateSchedule", example: { active: false } },
    response: {
      status: 200,
      description: "The updated schedule.",
      schema: "Schedule",
      example: { ...exampleSchedule, active: false },
    },
    errors: [400, 403, 404],
  },
  {
    method: "DELETE",
    path: "/schedules/{scheduleId}",
    tag: "Recurring processes",
    operationId: "deleteSchedule",
    summary: "Delete a schedule",
    description:
      "Processes the schedule started are kept; their `scheduleId` becomes `null`.",
    parameters: [scheduleId],
    response: { status: 204, description: "The schedule was deleted." },
    errors: [403, 404],
  },
];

// ---------------------------------------------------------------------------
// shared texts

export const API_INTRO = {
  title: "tasca REST API",
  version: "1.0.0",
  description: [
    "Read and change teams, projects, project tasks and processes of tasca from scripts and other tools.",
    "",
    "**Authentication.** Create an API key in tasca under *API keys* (user menu) and send it with every request, either as `Authorization: Bearer <key>` or as `X-API-Key: <key>`. A key acts as the user who created it, with that user's current role and team memberships: it can see and change exactly what the user can in the web interface. Keys can be revoked at any time and stop working while the user is deactivated.",
    "",
    "**Rate limit.** Each API key may send a limited number of requests per minute, set by an administrator. Short bursts up to the limit are fine; the limit then refills continuously over the minute. Responses carry `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset` (seconds until the full limit is available again). Above the limit, requests fail with `429 TOO_MANY_REQUESTS`; wait the number of seconds in `Retry-After` before sending the next one.",
    "",
    "**Requests.** Request bodies are JSON (`Content-Type: application/json`). Unknown fields are rejected, so typos do not go unnoticed. Ids are positive integers, timestamps are ISO 8601 in UTC and calendar days (`dueDate`) are `YYYY-MM-DD`.",
    "",
    '**Responses.** Successful responses wrap the result in `data` (lists, too). `DELETE` returns `204 No Content`. Errors return `{ "error": { "code", "message", "issues"? } }` with a matching HTTP status.',
  ].join("\n"),
};

export const API_ERROR_DOCS: {
  status: number;
  code: string;
  description: string;
}[] = [
  {
    status: 400,
    code: "VALIDATION_ERROR",
    description:
      "A field, query parameter or the body is invalid. `issues` lists every problem with its path.",
  },
  {
    status: 400,
    code: "INVALID_JSON / BAD_REQUEST",
    description:
      "The body is not valid JSON, or a referenced object (status, assignee, …) is not valid for this resource.",
  },
  {
    status: 401,
    code: "UNAUTHORIZED",
    description: "No API key was sent, or it is unknown, revoked or expired.",
  },
  {
    status: 403,
    code: "FORBIDDEN",
    description:
      "You are not a member of the team the resource belongs to, or your team role is too low.",
  },
  {
    status: 404,
    code: "NOT_FOUND",
    description: "The endpoint or the resource does not exist.",
  },
  {
    status: 405,
    code: "METHOD_NOT_ALLOWED",
    description:
      "The endpoint exists but not with this method; see the `Allow` header.",
  },
  {
    status: 409,
    code: "CONFLICT",
    description:
      "The resource's state does not allow the change, e.g. the project is completed or not all tasks are done yet.",
  },
  {
    status: 415,
    code: "UNSUPPORTED_MEDIA_TYPE",
    description: "A body was sent without `Content-Type: application/json`.",
  },
  {
    status: 429,
    code: "TOO_MANY_REQUESTS",
    description:
      "The API key sent more requests than the rate limit allows; see the `Retry-After` header.",
  },
];

// ---------------------------------------------------------------------------
// OpenAPI document

/** Every endpoint can also return these. */
export const API_COMMON_ERROR_STATUSES = [401, 429] as const;

export type ApiErrorResponseStatus =
  ApiErrorStatus | (typeof API_COMMON_ERROR_STATUSES)[number];

export const API_ERROR_RESPONSES: Record<ApiErrorResponseStatus, string> = {
  400: "Invalid request (VALIDATION_ERROR, INVALID_JSON or BAD_REQUEST).",
  401: "Missing, invalid or expired API key.",
  403: "Not allowed for your team role.",
  404: "The resource does not exist.",
  409: "The state of the resource does not allow the change.",
  429: "Rate limit exceeded; see the Retry-After header.",
};

function responseSchema(response: ApiResponse): JsonSchema | undefined {
  if (!response.schema) return undefined;
  const item = ref(response.schema);
  const data = response.list ? { type: "array", items: item } : item;
  return {
    type: "object",
    required: response.paginated ? ["data", "nextCursor"] : ["data"],
    properties: {
      data,
      ...(response.paginated && { nextCursor: nullable(idSchema) }),
    },
  };
}

function exampleBody(response: ApiResponse) {
  if (response.example === undefined) return undefined;
  return response.paginated
    ? { data: response.example, nextCursor: null }
    : { data: response.example };
}

export function buildOpenApiDocument(serverUrl: string, api: LocalizedApi) {
  const paths: Record<string, Record<string, unknown>> = {};
  const tagNames = new Map(api.tags.map((tag) => [tag.key, tag.name]));

  for (const endpoint of api.endpoints) {
    const errors = [...API_COMMON_ERROR_STATUSES, ...endpoint.errors].sort(
      (a, b) => a - b,
    ) as ApiErrorResponseStatus[];
    const responses: Record<string, unknown> = {
      [endpoint.response.status]: {
        description: endpoint.response.description,
        ...(endpoint.response.schema && {
          content: {
            "application/json": {
              schema: responseSchema(endpoint.response),
              example: exampleBody(endpoint.response),
            },
          },
        }),
      },
    };
    for (const status of errors) {
      responses[status] = {
        description: api.errorResponses[status],
        content: { "application/json": { schema: ref("Error") } },
      };
    }

    paths[endpoint.path] ??= {};
    paths[endpoint.path]![endpoint.method.toLowerCase()] = {
      operationId: endpoint.operationId,
      tags: [tagNames.get(endpoint.tag)],
      summary: endpoint.summary,
      ...(endpoint.description && { description: endpoint.description }),
      ...(endpoint.parameters && { parameters: endpoint.parameters }),
      ...(endpoint.requestBody && {
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: ref(endpoint.requestBody.schema),
              example: endpoint.requestBody.example,
            },
          },
        },
      }),
      responses,
    };
  }

  return {
    openapi: "3.1.0",
    info: {
      title: api.title,
      version: API_INTRO.version,
      description: api.intro,
    },
    servers: [{ url: serverUrl }],
    security: [{ bearerAuth: [] }, { apiKeyHeader: [] }],
    tags: api.tags.map((tag) => ({
      name: tag.name,
      description: tag.description,
    })),
    paths,
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          description: "`Authorization: Bearer tasca_…`",
        },
        apiKeyHeader: {
          type: "apiKey",
          in: "header",
          name: "X-API-Key",
        },
      },
      schemas: api.schemas,
    },
  };
}

export const API_SCHEMAS = schemas;
