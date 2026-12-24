"use client";

import Link from "next/link";
import { IconChevronRight, IconRepeat } from "@tabler/icons-react";
import { useTranslations } from "next-intl";
import type { ProcessListItem } from "~/types/api";
import { Skeleton } from "~/components/ui/skeleton";
import { TickStrip } from "~/components/ui/tick-strip";
import { StatusBadge } from "~/components/ui/status-badge";
import { processProgress } from "~/lib/process-fields";
import {
  DueBadge,
  PersonAvatar,
  personName,
} from "~/components/instance/process-people";

/** The first field identifies a process best (e.g. the hostname). */
export function processTitle(process: ProcessListItem) {
  const first = [...process.InstanceField].sort(
    (a, b) => a.order - b.order || a.id - b.id,
  )[0];
  const value = first?.value.trim();
  return value ? { label: first!.label, value } : null;
}

export function processCreator(process: ProcessListItem) {
  return process.createdBy
    ? (process.createdBy.displayName ?? process.createdBy.userName)
    : null;
}

/** Same grid and line heights as `ProcessRow`. */
export function ProcessRowSkeleton() {
  return (
    <li className="grid grid-cols-1 items-center gap-x-6 gap-y-3 px-4 py-3.5 sm:grid-cols-[minmax(0,1fr)_9rem_minmax(8rem,13rem)_1rem]">
      <div className="min-w-0">
        <div className="flex h-6 items-center">
          <Skeleton className="h-4 w-44 max-w-full" />
        </div>
        <div className="flex h-5 items-center">
          <Skeleton className="h-3.5 w-28" />
        </div>
      </div>
      <Skeleton className="hidden h-4 w-24 sm:block" />
      <Skeleton className="h-2 w-full" />
    </li>
  );
}

/** One process in the register: what, who, and how far along. */
export function ProcessRow({ process }: { process: ProcessListItem }) {
  const t = useTranslations();
  const identity = processTitle(process);
  const creator = processCreator(process) ?? t("common.unknown");
  const { done, total } = processProgress(process);
  const assignee = process.assignee ? personName(process.assignee) : null;

  return (
    <li>
      <Link
        href={`/dashboard/teams/${process.teamId}/processes/${process.id}`}
        className="group hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-ring/50 grid grid-cols-1 items-center gap-x-6 gap-y-3 px-4 py-3.5 transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-inset sm:grid-cols-[minmax(0,1fr)_9rem_minmax(8rem,13rem)_1rem]"
      >
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            <p className="line-clamp-2 font-medium wrap-anywhere">
              {identity ? identity.value : process.template.name}
            </p>
            {process.scheduleId !== null && (
              <IconRepeat
                className="text-muted-foreground size-3.5 shrink-0"
                role="img"
                aria-label={t("team.schedules.recurring")}
                title={t("team.schedules.recurring")}
              />
            )}
            {process.status === "COMPLETED" && (
              <StatusBadge status={process.status} />
            )}
          </div>
          <p className="text-muted-foreground flex min-w-0 items-center gap-3 text-sm">
            <span className="truncate">
              {identity ? process.template.name : t("team.processes.noDetails")}
            </span>
            <DueBadge
              dueDate={process.dueDate}
              open={process.status === "OPEN"}
            />
          </p>
        </div>

        <p
          className="text-muted-foreground hidden min-w-0 items-center gap-2 text-sm sm:flex"
          title={
            assignee
              ? `${t("team.process.assignee")}: ${assignee}`
              : `${t("common.creator")}: ${creator}`
          }
        >
          {assignee ? (
            <>
              <PersonAvatar name={assignee} />
              <span className="text-foreground truncate">{assignee}</span>
            </>
          ) : (
            <span className="truncate">{creator}</span>
          )}
        </p>

        <div className="flex items-center gap-3">
          <TickStrip
            done={done}
            total={total}
            label={t("components.progress.tasks", { done, total })}
            className="flex-1"
          />
          <span
            aria-hidden="true"
            className="text-muted-foreground w-9 shrink-0 text-right text-xs tabular-nums"
          >
            {done}/{total}
          </span>
        </div>

        <IconChevronRight
          aria-hidden="true"
          className="text-muted-foreground/60 group-hover:text-foreground hidden size-4 transition-colors sm:block"
        />
      </Link>
    </li>
  );
}
