"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  IconCalendarDue,
  IconClockHour4,
  IconUserOff,
} from "@tabler/icons-react";
import { api } from "~/trpc/react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { StatusChip, StatusDot } from "~/components/project/status-chip";
import { dateToIsoDate } from "~/lib/validators/project";
import { cn, initialsOf, showErrorToast } from "~/lib/utils";
import { formatDuration } from "~/lib/time-entry";
import { isDemoRestrictedError } from "~/lib/demo";
import {
  nameOf,
  type Members,
  type ProjectData,
  type ProjectStatusRow,
  type ProjectTaskRow,
} from "~/app/dashboard/teams/[id]/(users)/projects/[pid]/types";

/*
 * Building blocks shared by the task list and the task board.
 */

export type TaskPatch = { statusId?: number; editorId?: number | null };

/**
 * Quick changes from the list (status, editor). The list updates right away
 * and is refetched once the server answered.
 */
export function useQuickUpdate(
  project: ProjectData,
  members: Members | undefined,
) {
  const t = useTranslations();
  const utils = api.useUtils();
  const { mutate } = api.teamProjects.updateTask.useMutation({
    onError: (error) => {
      showErrorToast(
        t,
        isDemoRestrictedError(error) ? "demo.restricted" : undefined,
      );
    },
    onSettled: () => {
      void utils.teamProjects.find.invalidate({ id: project.id });
    },
  });

  return (task: ProjectTaskRow, patch: TaskPatch) => {
    utils.teamProjects.find.setData({ id: project.id }, (previous) => {
      if (!previous) return previous;
      return {
        ...previous,
        ProjectTask: previous.ProjectTask.map((candidate) => {
          if (candidate.id !== task.id) return candidate;
          const next = { ...candidate };
          if (patch.statusId !== undefined) {
            const status = previous.ProjectStatus.find(
              (option) => option.id === patch.statusId,
            );
            next.statusId = patch.statusId;
            if (status) next.status = status.done ? "COMPLETED" : "OPEN";
          }
          if (patch.editorId !== undefined) {
            const member = members?.find(
              (option) => option.userId === patch.editorId,
            );
            next.editorId = patch.editorId;
            next.editor = member
              ? {
                  id: member.userId,
                  userName: member.user.userName,
                  displayName: member.user.displayName,
                }
              : null;
          }
          return next;
        }),
      };
    });
    mutate({ id: task.id, ...patch });
  };
}

export function StatusMenu({
  status,
  statuses,
  disabled,
  onChange,
}: {
  status: ProjectStatusRow | undefined;
  statuses: ProjectStatusRow[];
  disabled: boolean;
  onChange: (statusId: number) => void;
}) {
  const t = useTranslations();
  const chip = (
    <StatusChip
      name={status?.name ?? t("common.unknown")}
      color={status?.color ?? "gray"}
    />
  );

  if (disabled) return chip;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="focus-visible:ring-ring/50 rounded-full outline-none focus-visible:ring-[3px]"
        aria-label={t("team.project.changeStatus", {
          status: status?.name ?? "",
        })}
      >
        {chip}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>{t("forms.projectTask.status")}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup
          value={status ? String(status.id) : undefined}
          onValueChange={(value) => onChange(Number(value))}
        >
          {statuses.map((option) => (
            <DropdownMenuRadioItem key={option.id} value={String(option.id)}>
              <StatusDot color={option.color} />
              {option.name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Initials of the editor, or a dashed placeholder when nobody is assigned. */
export function EditorAvatar({
  name,
  className,
}: {
  name: string | null;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-full text-[0.65rem] font-semibold",
        name
          ? "bg-accent text-accent-foreground"
          : "text-muted-foreground border border-dashed",
        className,
      )}
    >
      {name ? initialsOf(name) : <IconUserOff className="size-3.5" />}
    </span>
  );
}

/**
 * Editor of a task as a select with avatar and name (task list). Read-only
 * projects show the same avatar and name without the select.
 */
export function EditorSelect({
  task,
  members,
  disabled,
  onChange,
  className,
}: {
  task: ProjectTaskRow;
  members: Members | undefined;
  disabled: boolean;
  onChange: (editorId: number | null) => void;
  className?: string;
}) {
  const t = useTranslations();
  const name = task.editor ? nameOf(task.editor) : null;
  const label = name ?? t("team.project.unassigned");

  if (disabled) {
    return (
      <span
        className={cn(
          "flex min-w-0 items-center gap-2 text-sm",
          !name && "text-muted-foreground",
          className,
        )}
      >
        <EditorAvatar name={name} className="size-6" />
        <span className="truncate">{label}</span>
      </span>
    );
  }

  // the current editor may have left the team; keep it selectable so the
  // trigger still shows them
  const options =
    members?.map((member) => ({
      id: member.userId,
      name: nameOf(member.user),
    })) ?? [];
  if (task.editor && !options.some((option) => option.id === task.editor?.id)) {
    options.unshift({ id: task.editor.id, name: nameOf(task.editor) });
  }

  return (
    <Select
      value={task.editorId !== null ? String(task.editorId) : "none"}
      onValueChange={(value) =>
        onChange(value === "none" ? null : Number(value))
      }
    >
      <SelectTrigger
        size="sm"
        aria-label={`${t("team.project.assignedTo", { name: label })}. ${t("team.project.changeEditor")}`}
        className={cn("min-w-0 pl-1.5", className)}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        <SelectItem value="none">
          <EditorAvatar name={null} className="size-6" />
          <span className="text-muted-foreground">
            {t("team.project.unassigned")}
          </span>
        </SelectItem>
        {options.length > 0 && <SelectSeparator />}
        {options.map((option) => (
          <SelectItem key={option.id} value={String(option.id)}>
            <EditorAvatar name={option.name} className="size-6" />
            <span className="truncate">{option.name}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function EditorMenu({
  task,
  members,
  disabled,
  onChange,
}: {
  task: ProjectTaskRow;
  members: Members | undefined;
  disabled: boolean;
  onChange: (editorId: number | null) => void;
}) {
  const t = useTranslations();
  const name = task.editor ? nameOf(task.editor) : null;
  const avatar = <EditorAvatar name={name} />;
  const label = name
    ? t("team.project.assignedTo", { name })
    : t("team.project.unassigned");

  if (disabled) {
    return (
      <span title={label} aria-label={label} role="img">
        {avatar}
      </span>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="focus-visible:ring-ring/50 rounded-full outline-none focus-visible:ring-[3px]"
        aria-label={`${label}. ${t("team.project.changeEditor")}`}
        title={label}
      >
        {avatar}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>{t("team.common.editor")}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup
          value={task.editorId ? String(task.editorId) : "none"}
          onValueChange={(value) =>
            onChange(value === "none" ? null : Number(value))
          }
        >
          <DropdownMenuRadioItem value="none">
            {t("team.project.unassigned")}
          </DropdownMenuRadioItem>
          {members?.map((member) => (
            <DropdownMenuRadioItem
              key={member.userId}
              value={String(member.userId)}
            >
              {nameOf(member.user)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Due date of a task, red when overdue and amber when due today. In the list
 * it keeps a fixed width so the columns line up; `compact` (board cards)
 * drops that and renders nothing without a date.
 */
export function DueDate({
  task,
  today,
  compact = false,
}: {
  task: ProjectTaskRow;
  today: string;
  compact?: boolean;
}) {
  const t = useTranslations();
  const format = useFormatter();
  if (!task.dueDate) {
    return compact ? null : (
      <span className="hidden w-24 sm:block" aria-hidden="true" />
    );
  }

  const due = dateToIsoDate(task.dueDate);
  const open = task.status === "OPEN";
  const overdue = open && due < today;
  const dueToday = open && due === today;
  const sameYear = due.slice(0, 4) === today.slice(0, 4);
  const label = format.dateTime(task.dueDate, {
    day: "numeric",
    month: "short",
    year: sameYear ? undefined : "numeric",
    // due dates are calendar days, stored as midnight UTC
    timeZone: "UTC",
  });

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 text-xs whitespace-nowrap tabular-nums",
        !compact && "w-24 justify-end",
        overdue
          ? "text-destructive font-medium"
          : dueToday
            ? "text-signal-foreground font-medium"
            : "text-muted-foreground",
      )}
    >
      <IconCalendarDue className="size-3.5" aria-hidden="true" />
      <span className="sr-only">{t("forms.projectTask.dueDate")}: </span>
      {dueToday ? t("team.project.dueToday") : label}
      {overdue && (
        <span className="sr-only"> ({t("team.project.overdue")})</span>
      )}
    </span>
  );
}

/**
 * Time tracked on a task. Like {@link DueDate}, the list keeps a fixed width
 * so the columns line up; `compact` (board cards) renders nothing without
 * tracked time.
 */
export function TrackedTime({
  task,
  compact = false,
}: {
  task: ProjectTaskRow;
  compact?: boolean;
}) {
  const t = useTranslations();
  if (task.trackedMinutes === 0) {
    return compact ? null : (
      <span className="hidden w-20 sm:block" aria-hidden="true" />
    );
  }

  const duration = formatDuration(task.trackedMinutes);
  return (
    <span
      className={cn(
        "text-muted-foreground inline-flex shrink-0 items-center gap-1 text-xs whitespace-nowrap tabular-nums",
        !compact && "w-20 justify-end",
      )}
      title={t("team.project.time.tracked", { duration })}
    >
      <IconClockHour4 className="size-3.5" aria-hidden="true" />
      <span className="sr-only">
        {t("team.project.time.tracked", { duration })}
      </span>
      <span aria-hidden="true">{duration}</span>
    </span>
  );
}
