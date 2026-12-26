/**
 * Maps database rows to the stable JSON shapes of the REST API. Keep these in
 * line with the schemas in `openapi.ts`: they are the public contract, while
 * the tRPC procedures behind them may change with the UI.
 */
import type {
  FieldType,
  InstanceStatus,
  ProcessStatus,
  Role,
  StepStatus,
  TeamRole,
} from "@prisma/client";
import { dateToIsoDate } from "~/lib/validators";
import {
  isStepVisible,
  processProgress,
  stringList,
} from "~/lib/process-fields";

type UserRow = { id: number; userName: string; displayName: string | null };

/** Sorts fields and tasks the way the web interface shows them. */
const inOrder = (
  a: { order: number; id: number },
  b: { order: number; id: number },
) => a.order - b.order || a.id - b.id;

export function serializeUser(user: UserRow | null | undefined) {
  if (!user) return null;
  return {
    id: user.id,
    userName: user.userName,
    displayName: user.displayName,
  };
}

export function serializeMe(user: UserRow & { role: Role }) {
  return { ...serializeUser(user)!, role: user.role };
}

export function serializeTeam(
  team: {
    id: number;
    name: string;
    description: string | null;
    personal: boolean;
    createdAt: Date;
    memberCount: number;
  },
  role: TeamRole | null,
) {
  return {
    id: team.id,
    name: team.name,
    description: team.description,
    personal: team.personal,
    createdAt: team.createdAt.toISOString(),
    memberCount: team.memberCount,
    role,
  };
}

export function serializeMember(member: {
  role: TeamRole;
  joinedAt: Date;
  user: UserRow;
}) {
  return {
    user: serializeUser(member.user),
    role: member.role,
    joinedAt: member.joinedAt.toISOString(),
  };
}

type StatusRow = {
  id: number;
  name: string;
  color: string;
  order: number;
  done: boolean;
};

export function serializeStatus(status: StatusRow) {
  return {
    id: status.id,
    name: status.name,
    color: status.color,
    order: status.order,
    done: status.done,
  };
}

function progressOf(items: { status: InstanceStatus }[]) {
  return {
    total: items.length,
    completed: items.filter((item) => item.status === "COMPLETED").length,
  };
}

export function serializeProject(project: {
  id: number;
  teamId: number;
  name: string;
  description: string | null;
  status: InstanceStatus;
  createdById: number | null;
  taskCounts: { total: number; completed: number };
}) {
  return {
    id: project.id,
    teamId: project.teamId,
    name: project.name,
    description: project.description,
    status: project.status,
    createdById: project.createdById,
    progress: {
      total: project.taskCounts.total,
      completed: project.taskCounts.completed,
    },
  };
}

export function serializeProjectDetail(
  project: Omit<Parameters<typeof serializeProject>[0], "taskCounts"> & {
    ProjectStatus: StatusRow[];
    ProjectTask: { status: InstanceStatus }[];
  },
) {
  return {
    ...serializeProject({
      ...project,
      taskCounts: progressOf(project.ProjectTask),
    }),
    statuses: project.ProjectStatus.map(serializeStatus),
  };
}

type TaskRow = {
  id: number;
  projectId: number;
  task: string;
  description: string | null;
  status: InstanceStatus;
  statusId: number | null;
  editor: UserRow | null;
  dueDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
  trackedMinutes: number;
};

export function serializeTask(
  task: TaskRow,
  statuses: Map<number, StatusRow> | StatusRow | null,
) {
  const status =
    statuses === null || task.statusId === null
      ? null
      : statuses instanceof Map
        ? (statuses.get(task.statusId) ?? null)
        : statuses;
  return {
    id: task.id,
    projectId: task.projectId,
    title: task.task,
    description: task.description,
    completed: task.status === "COMPLETED",
    status: status ? serializeStatus(status) : null,
    assignee: serializeUser(task.editor),
    dueDate: task.dueDate ? dateToIsoDate(task.dueDate) : null,
    trackedMinutes: task.trackedMinutes,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
  };
}

export function serializeTimeEntry(entry: {
  id: number;
  taskId: number;
  user: UserRow | null;
  date: Date;
  minutes: number;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: entry.id,
    taskId: entry.taskId,
    user: serializeUser(entry.user),
    date: dateToIsoDate(entry.date),
    minutes: entry.minutes,
    note: entry.note,
    createdAt: entry.createdAt.toISOString(),
    updatedAt: entry.updatedAt.toISOString(),
  };
}

export function serializeTemplate(template: {
  id: number;
  teamId: number;
  name: string;
  description: string | null;
  needsSignature: boolean;
  active: boolean;
  createdAt: Date;
  createdBy: UserRow | null;
}) {
  return {
    id: template.id,
    teamId: template.teamId,
    name: template.name,
    description: template.description,
    needsSignature: template.needsSignature,
    active: template.active,
    createdAt: template.createdAt.toISOString(),
    createdBy: serializeUser(template.createdBy),
  };
}

export function serializeTemplateDetail(
  template: Parameters<typeof serializeTemplate>[0] & {
    TemplateField: {
      id: number;
      label: string;
      placeHolder: string | null;
      fieldType: FieldType;
      options: unknown;
      required: boolean;
      defaultValue: string | null;
      order: number;
    }[];
    TemplateTask: {
      id: number;
      task: string;
      description: string;
      order: number;
      conditionFieldId: number | null;
      conditionValues: unknown;
      assignee: UserRow | null;
      dueAfterDays: number | null;
    }[];
  },
) {
  return {
    ...serializeTemplate(template),
    tasks: [...template.TemplateTask].sort(inOrder).map((task) => ({
      id: task.id,
      title: task.task,
      description: task.description,
      order: task.order,
      condition:
        task.conditionFieldId !== null
          ? {
              fieldId: task.conditionFieldId,
              values: stringList(task.conditionValues),
            }
          : null,
      assignee: serializeUser(task.assignee),
      dueAfterDays: task.dueAfterDays,
    })),
    fields: [...template.TemplateField].sort(inOrder).map((field) => ({
      id: field.id,
      label: field.label,
      placeholder: field.placeHolder,
      type: field.fieldType,
      options: field.fieldType === "SELECT" ? stringList(field.options) : null,
      required: field.required,
      defaultValue: field.defaultValue,
      order: field.order,
    })),
  };
}

export function serializeSchedule(schedule: {
  id: number;
  templateId: number;
  frequency: string;
  interval: number;
  weekday: number | null;
  dayOfMonth: number | null;
  month: number | null;
  startDate: Date;
  nextRunOn: Date;
  lastRunAt: Date | null;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy: UserRow | null;
  assignee: UserRow | null;
  dueAfterDays: number | null;
  FieldValue: { fieldId: number; value: string; field: { label: string } }[];
  InstanceTemplate: { id: number; status: ProcessStatus; createdAt: Date }[];
}) {
  const last = schedule.InstanceTemplate[0];
  return {
    id: schedule.id,
    templateId: schedule.templateId,
    frequency: schedule.frequency,
    interval: schedule.interval,
    weekday: schedule.weekday,
    dayOfMonth: schedule.dayOfMonth,
    month: schedule.month,
    startDate: dateToIsoDate(schedule.startDate),
    active: schedule.active,
    nextRunOn: dateToIsoDate(schedule.nextRunOn),
    lastRunAt: schedule.lastRunAt?.toISOString() ?? null,
    lastProcess: last
      ? {
          id: last.id,
          status: last.status,
          createdAt: last.createdAt.toISOString(),
        }
      : null,
    assignee: serializeUser(schedule.assignee),
    dueAfterDays: schedule.dueAfterDays,
    values: schedule.FieldValue.map(({ fieldId, field, value }) => ({
      fieldId,
      label: field.label,
      value,
    })),
    createdBy: serializeUser(schedule.createdBy),
    createdAt: schedule.createdAt.toISOString(),
    updatedAt: schedule.updatedAt.toISOString(),
  };
}

type StepRow = {
  status: StepStatus;
  conditionFieldId: number | null;
  conditionValues: unknown;
};

type ProcessRow = {
  id: number;
  teamId: number;
  status: ProcessStatus;
  createdAt: Date;
  closedAt: Date | null;
  cancelReason: string | null;
  template: { id: number; name: string };
  createdBy: UserRow | null;
  assignee: UserRow | null;
  dueDate: Date | null;
  scheduleId: number | null;
  InstanceTask: StepRow[];
  InstanceField: { id: number; value: string }[];
};

export function serializeProcess(process: ProcessRow) {
  const progress = processProgress(process);
  return {
    id: process.id,
    teamId: process.teamId,
    template: { id: process.template.id, name: process.template.name },
    status: process.status,
    createdAt: process.createdAt.toISOString(),
    closedAt: process.closedAt?.toISOString() ?? null,
    cancelReason: process.cancelReason,
    createdBy: serializeUser(process.createdBy),
    assignee: serializeUser(process.assignee),
    dueDate: process.dueDate ? dateToIsoDate(process.dueDate) : null,
    scheduleId: process.scheduleId,
    progress: { total: progress.total, completed: progress.done },
  };
}

export function serializeProcessDetail(
  process: ProcessRow & {
    template: {
      id: number;
      name: string;
      description: string | null;
      version: number;
    };
    templateVersion: number;
    closedBy: UserRow | null;
    InstanceTask: (StepRow & {
      id: number;
      updatedAt: Date;
      title: string;
      description: string;
      order: number;
      note: string | null;
      assignee: UserRow | null;
      dueDate: Date | null;
      completedAt: Date | null;
      completedBy: UserRow | null;
    })[];
    InstanceField: {
      id: number;
      value: string;
      updatedAt: Date;
      label: string;
      placeHolder: string | null;
      fieldType: FieldType;
      options: unknown;
      required: boolean;
      order: number;
    }[];
    Signature: {
      signature: string | null;
      signerName: string | null;
      signedAt: Date | null;
      signedBy: UserRow | null;
    } | null;
    changedAfterSigning: Date | null;
  },
) {
  const values = new Map(
    process.InstanceField.map((field) => [field.id, field.value]),
  );
  const signature = process.Signature;
  return {
    ...serializeProcess(process),
    closedBy: serializeUser(process.closedBy),
    template: {
      id: process.template.id,
      name: process.template.name,
      description: process.template.description,
    },
    templateChanged: process.templateVersion < process.template.version,
    tasks: [...process.InstanceTask].sort(inOrder).map((task) => ({
      id: task.id,
      title: task.title,
      description: task.description,
      order: task.order,
      completed: task.status === "COMPLETED",
      status: task.status,
      applicable: isStepVisible(task, values),
      assignee: serializeUser(task.assignee),
      dueDate: task.dueDate ? dateToIsoDate(task.dueDate) : null,
      note: task.note,
      completedAt: task.completedAt?.toISOString() ?? null,
      completedBy: serializeUser(task.completedBy),
      updatedAt: task.updatedAt.toISOString(),
    })),
    fields: [...process.InstanceField].sort(inOrder).map((field) => ({
      id: field.id,
      label: field.label,
      placeholder: field.placeHolder,
      type: field.fieldType,
      options: field.fieldType === "SELECT" ? stringList(field.options) : null,
      required: field.required,
      order: field.order,
      value: field.value,
      updatedAt: field.updatedAt.toISOString(),
    })),
    signature: {
      required: signature !== null,
      signed: !!signature?.signature,
      signerName: signature?.signerName ?? null,
      signedAt: signature?.signedAt?.toISOString() ?? null,
      signedBy: serializeUser(signature?.signedBy),
      changedAfterSigning: process.changedAfterSigning?.toISOString() ?? null,
    },
  };
}

export function serializeProcessEvent(event: {
  id: number;
  type: string;
  createdAt: Date;
  user: UserRow | null;
  targetId: number | null;
  targetName: string | null;
  oldValue: string | null;
  newValue: string | null;
}) {
  return {
    id: event.id,
    type: event.type,
    createdAt: event.createdAt.toISOString(),
    user: serializeUser(event.user),
    targetId: event.targetId,
    targetName: event.targetName,
    oldValue: event.oldValue,
    newValue: event.newValue,
  };
}
