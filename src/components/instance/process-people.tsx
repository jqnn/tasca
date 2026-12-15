"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { IconCalendarDue, IconUserOff } from "@tabler/icons-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { cn, initialsOf } from "~/lib/utils";
import { dateToIsoDate } from "~/lib/validators/project";
import { localIsoDate } from "~/lib/project-status";

type Person = { id: number; userName: string; displayName: string | null };

export function personName(user: {
  displayName: string | null;
  userName: string;
}) {
  return user.displayName ?? user.userName;
}

/** Initials of a person, or a dashed placeholder for nobody. */
export function PersonAvatar({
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
        "flex size-6 shrink-0 items-center justify-center rounded-full text-[0.6rem] font-semibold",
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
 * Picks a team member (or nobody). A current value that is no longer a
 * member stays selectable so the trigger still shows it.
 */
export function AssigneeSelect({
  id,
  value,
  current,
  members,
  onChange,
  disabled = false,
  label,
  className,
}: {
  id?: string;
  value: number | null;
  /** The assigned user as stored, shown even if they left the team. */
  current?: Person | null;
  members: { userId: number; user: Person }[] | undefined;
  onChange: (userId: number | null) => void;
  disabled?: boolean;
  label: string;
  className?: string;
}) {
  const t = useTranslations();
  const options =
    members?.map((member) => ({
      id: member.userId,
      name: personName(member.user),
    })) ?? [];
  if (current && !options.some((option) => option.id === current.id)) {
    options.unshift({ id: current.id, name: personName(current) });
  }

  return (
    <Select
      value={value !== null ? String(value) : "none"}
      onValueChange={(next) => onChange(next === "none" ? null : Number(next))}
      disabled={disabled}
    >
      <SelectTrigger
        id={id}
        aria-label={label}
        className={cn("min-w-0 pl-1.5", className)}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="start">
        <SelectItem value="none">
          <PersonAvatar name={null} />
          <span className="text-muted-foreground">
            {t("team.process.unassigned")}
          </span>
        </SelectItem>
        {options.length > 0 && <SelectSeparator />}
        {options.map((option) => (
          <SelectItem key={option.id} value={String(option.id)}>
            <PersonAvatar name={option.name} />
            <span className="truncate">{option.name}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Whether an open item with this due date is overdue / due today. */
export function dueState(dueDate: Date | null, open: boolean) {
  if (!dueDate || !open) return "none" as const;
  const due = dateToIsoDate(dueDate);
  const today = localIsoDate();
  if (due < today) return "overdue" as const;
  if (due === today) return "today" as const;
  return "upcoming" as const;
}

/** Due date of a process: red when overdue, amber when due today. */
export function DueBadge({
  dueDate,
  open,
  className,
}: {
  dueDate: Date | null;
  open: boolean;
  className?: string;
}) {
  const t = useTranslations();
  const format = useFormatter();
  if (!dueDate) return null;

  const state = dueState(dueDate, open);
  const date = format.dateTime(dueDate, {
    day: "numeric",
    month: "short",
    year:
      dueDate.getUTCFullYear() === new Date().getFullYear()
        ? undefined
        : "numeric",
    // due dates are calendar days, stored as midnight UTC
    timeZone: "UTC",
  });

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 text-xs whitespace-nowrap tabular-nums",
        state === "overdue"
          ? "text-destructive font-medium"
          : state === "today"
            ? "text-signal-foreground font-medium"
            : "text-muted-foreground",
        className,
      )}
    >
      <IconCalendarDue className="size-3.5" aria-hidden="true" />
      {state === "overdue"
        ? t("team.process.overdue", { date })
        : state === "today"
          ? t("team.process.dueToday")
          : t("team.process.dueOn", { date })}
    </span>
  );
}
