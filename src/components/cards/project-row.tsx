"use client";

import Link from "next/link";
import { IconChevronRight } from "@tabler/icons-react";
import { useTranslations } from "next-intl";
import type { RouterOutputs } from "~/trpc/react";
import { Skeleton } from "~/components/ui/skeleton";
import { TickStrip } from "~/components/ui/tick-strip";
import { StatusBadge } from "~/components/ui/status-badge";

export type ProjectListItem = RouterOutputs["teamProjects"]["findAll"][number];

/** Same grid and line heights as `ProjectRow`. */
export function ProjectRowSkeleton() {
  return (
    <li className="grid grid-cols-1 items-center gap-x-6 gap-y-3 px-4 py-3.5 sm:grid-cols-[minmax(0,1fr)_minmax(8rem,13rem)_1rem]">
      <div className="min-w-0">
        <div className="flex h-6 items-center">
          <Skeleton className="h-4 w-44 max-w-full" />
        </div>
        <div className="flex h-5 items-center">
          <Skeleton className="h-3.5 w-64 max-w-full" />
        </div>
      </div>
      <Skeleton className="h-2 w-full" />
    </li>
  );
}

/** One project in the list, with its task progress. */
export function ProjectRow({ project }: { project: ProjectListItem }) {
  const t = useTranslations();
  const total = project.ProjectTask.length;
  const done = project.ProjectTask.filter(
    (task) => task.status === "COMPLETED",
  ).length;

  return (
    <li>
      <Link
        href={`/dashboard/teams/${project.teamId}/projects/${project.id}`}
        className="group hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-ring/50 grid grid-cols-1 items-center gap-x-6 gap-y-3 px-4 py-3.5 transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-inset sm:grid-cols-[minmax(0,1fr)_minmax(8rem,13rem)_1rem]"
      >
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            <p
              className="line-clamp-2 font-medium wrap-anywhere"
              title={project.name}
            >
              {project.name}
            </p>
            {project.status === "COMPLETED" && (
              <StatusBadge status={project.status} />
            )}
          </div>
          {project.description && (
            <p className="text-muted-foreground truncate text-sm">
              {project.description}
            </p>
          )}
        </div>

        {total > 0 ? (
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
        ) : (
          <p className="text-muted-foreground text-xs">
            {t("team.projects.noTasks")}
          </p>
        )}

        <IconChevronRight
          aria-hidden="true"
          className="text-muted-foreground/60 group-hover:text-foreground hidden size-4 transition-colors sm:block"
        />
      </Link>
    </li>
  );
}
