/**
 * Maps database rows to the stable JSON shapes of the REST API. Keep these in
 * line with the schemas in `openapi.ts`: they are the public contract, while
 * the tRPC procedures behind them may change with the UI.
 */
import type { FieldType, InstanceStatus, Role, TeamRole } from "@prisma/client";
import { dateToIsoDate } from "~/lib/validators";

type UserRow = { id: number; userName: string; displayName: string | null };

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
    TeamMember: unknown[];
  },
  role: TeamRole | null,
) {
  return {
    id: team.id,
    name: team.name,
    description: team.description,
    personal: team.personal,
    createdAt: team.createdAt.toISOString(),
    memberCount: team.TeamMember.length,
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
  ProjectTask: { status: InstanceStatus }[];
}) {
  return {
    id: project.id,
    teamId: project.teamId,
    name: project.name,
    description: project.description,
    status: project.status,
    createdById: project.createdById,
    progress: progressOf(project.ProjectTask),
  };
}

export function serializeProjectDetail(
  project: Parameters<typeof serializeProject>[0] & {
    ProjectStatus: StatusRow[];
  },
) {
  return {
    ...serializeProject(project),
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
  createdAt: Date;
  createdBy: UserRow | null;
}) {
  return {
    id: template.id,
    teamId: template.teamId,
    name: template.name,
    description: template.description,
    needsSignature: template.needsSignature,
    createdAt: template.createdAt.toISOString(),
    createdBy: serializeUser(template.createdBy),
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
  InstanceTemplate: { id: number; status: InstanceStatus; createdAt: Date }[];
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
    createdBy: serializeUser(schedule.createdBy),
    createdAt: schedule.createdAt.toISOString(),
    updatedAt: schedule.updatedAt.toISOString(),
  };
}

type ProcessRow = {
  id: number;
  teamId: number;
  status: InstanceStatus;
  createdAt: Date;
  closedAt: Date | null;
  template: { id: number; name: string };
  createdBy: UserRow | null;
  scheduleId: number | null;
  InstanceTask: { status: InstanceStatus }[];
};

export function serializeProcess(process: ProcessRow) {
  return {
    id: process.id,
    teamId: process.teamId,
    template: { id: process.template.id, name: process.template.name },
    status: process.status,
    createdAt: process.createdAt.toISOString(),
    closedAt: process.closedAt?.toISOString() ?? null,
    createdBy: serializeUser(process.createdBy),
    scheduleId: process.scheduleId,
    progress: progressOf(process.InstanceTask),
  };
}

export function serializeProcessDetail(
  process: ProcessRow & {
    template: { id: number; name: string; description: string | null };
    InstanceTask: {
      id: number;
      status: InstanceStatus;
      updatedAt: Date;
      task: { task: string; description: string; order: number };
    }[];
    InstanceField: {
      id: number;
      value: string;
      updatedAt: Date;
      field: {
        label: string;
        placeHolder: string | null;
        fieldType: FieldType;
        order: number;
      };
    }[];
    Signature: { signature: string | null } | null;
  },
) {
  return {
    ...serializeProcess(process),
    template: {
      id: process.template.id,
      name: process.template.name,
      description: process.template.description,
    },
    tasks: [...process.InstanceTask]
      .sort((a, b) => a.task.order - b.task.order || a.id - b.id)
      .map((task) => ({
        id: task.id,
        title: task.task.task,
        description: task.task.description,
        order: task.task.order,
        completed: task.status === "COMPLETED",
        updatedAt: task.updatedAt.toISOString(),
      })),
    fields: [...process.InstanceField]
      .sort((a, b) => a.field.order - b.field.order || a.id - b.id)
      .map((field) => ({
        id: field.id,
        label: field.field.label,
        placeholder: field.field.placeHolder,
        type: field.field.fieldType,
        order: field.field.order,
        value: field.value,
        updatedAt: field.updatedAt.toISOString(),
      })),
    signature: process.Signature
      ? { required: true, signed: !!process.Signature.signature }
      : { required: false, signed: false },
  };
}
