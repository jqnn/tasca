"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import {
  IconAlertTriangle,
  IconArrowRight,
  IconChecklist,
  IconCircleCheck,
  IconFolder,
  IconPlus,
  IconUser,
} from "@tabler/icons-react";
import { api } from "~/trpc/react";
import { useTeam } from "~/context/TeamProvider";
import { PageHeader } from "~/components/ui/site-header";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "~/components/ui/tooltip";
import { ProcessRow } from "~/components/cards/process-row";
import { ProjectRow } from "~/components/cards/project-row";
import CreateTaskByTemplateDialog from "~/app/dashboard/teams/[id]/(users)/processes/(dialogs)/create-task";
import {
  bucketActivity,
  OVERVIEW_ACTIVITY_WEEKS,
  OVERVIEW_COMPLETED_DAYS,
  OVERVIEW_STALE_DAYS,
  type ActivityWeek,
} from "~/lib/team-overview";
import { cn } from "~/lib/utils";
import { localIsoDate } from "~/lib/project-status";
import { dateToIsoDate } from "~/lib/validators/project";

/** Due date of one of "my tasks", red once it is overdue. */
function TaskDue({ date }: { date: Date }) {
  const t = useTranslations();
  const format = useFormatter();
  const today = localIsoDate();
  const due = dateToIsoDate(date);

  return (
    <span
      className={cn(
        "shrink-0 text-xs whitespace-nowrap tabular-nums",
        due < today
          ? "text-destructive font-medium"
          : due === today
            ? "text-signal-foreground font-medium"
            : "text-muted-foreground",
      )}
    >
      <span className="sr-only">{t("forms.projectTask.dueDate")}: </span>
      {due === today
        ? t("team.project.dueToday")
        : format.dateTime(date, {
            day: "numeric",
            month: "short",
            timeZone: "UTC",
          })}
    </span>
  );
}

/** The team's landing page: key figures, own work and what is in flight. */
export function TeamOverview() {
  const t = useTranslations();
  const router = useRouter();
  const { team } = useTeam();
  const [showModal, setShowModal] = React.useState(false);
  const base = `/dashboard/teams/${team.id}`;

  const { data, status } = api.team.overview.useQuery({ id: team.id });

  const createButton = (
    <Button onClick={() => setShowModal(true)}>
      <IconPlus aria-hidden="true" />
      {t("team.processes.new")}
    </Button>
  );

  return (
    <div className="flex w-full flex-col gap-8">
      <PageHeader
        title={t("team.navigation.overview")}
        description={t("team.overview.description")}
        actions={createButton}
        className="pb-0"
      />

      {status !== "success" ? (
        <OverviewSkeleton />
      ) : (
        <>
          <section
            aria-label={t("team.overview.figures")}
            className="grid grid-cols-2 gap-3 lg:grid-cols-4"
          >
            <StatTile
              href={`${base}/processes`}
              icon={<IconChecklist />}
              label={t("team.overview.stats.openProcesses")}
              value={data.counts.openProcesses}
              hint={
                data.counts.staleProcesses > 0
                  ? t("team.overview.stats.stale", {
                      count: data.counts.staleProcesses,
                      days: OVERVIEW_STALE_DAYS,
                    })
                  : t("team.overview.stats.noneStale")
              }
              warning={data.counts.staleProcesses > 0}
            />
            <StatTile
              href={`${base}/processes`}
              icon={<IconCircleCheck />}
              label={t("team.overview.stats.completed")}
              value={data.counts.completedProcesses}
              hint={t("team.overview.stats.lastDays", {
                days: OVERVIEW_COMPLETED_DAYS,
              })}
            />
            <StatTile
              href={`${base}/projects`}
              icon={<IconFolder />}
              label={t("team.overview.stats.openProjects")}
              value={data.counts.openProjects}
              hint={t("team.overview.stats.openTasks", {
                count: data.counts.openTasks,
              })}
            />
            <StatTile
              href={`${base}/projects`}
              icon={<IconUser />}
              label={t("team.overview.stats.myTasks")}
              value={data.counts.myTasks}
              hint={
                data.counts.unassignedTasks > 0
                  ? t("team.overview.stats.unassigned", {
                      count: data.counts.unassignedTasks,
                    })
                  : t("team.overview.stats.allAssigned")
              }
              warning={data.counts.unassignedTasks > 0}
            />
          </section>

          <div className="grid gap-6 lg:grid-cols-5">
            <Panel
              title={t("team.overview.myTasks.title")}
              className="lg:col-span-2"
            >
              {data.myTasks.length > 0 ? (
                <ul className="divide-y overflow-hidden rounded-lg border">
                  {data.myTasks.map((task) => (
                    <li key={task.id}>
                      <Link
                        href={`${base}/projects/${task.project.id}`}
                        className="hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-ring/50 flex items-center gap-3 px-4 py-3 transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
                      >
                        <span
                          aria-hidden="true"
                          className="bg-signal size-1.5 shrink-0 rounded-full"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">
                            {task.task}
                          </span>
                          <span className="text-muted-foreground block truncate text-xs">
                            {task.project.name}
                          </span>
                        </span>
                        {task.dueDate && <TaskDue date={task.dueDate} />}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <PanelEmpty>{t("team.overview.myTasks.empty")}</PanelEmpty>
              )}
              {data.counts.myTasks > data.myTasks.length && (
                <p className="text-muted-foreground mt-2 text-xs">
                  {t("team.overview.more", {
                    count: data.counts.myTasks - data.myTasks.length,
                  })}
                </p>
              )}
            </Panel>

            <Panel
              title={t("team.overview.activity.title")}
              description={t("team.overview.activity.description", {
                weeks: OVERVIEW_ACTIVITY_WEEKS,
              })}
              className="lg:col-span-3"
            >
              <ActivityChart weeks={bucketActivity(data.activity)} />
            </Panel>
          </div>

          <Panel
            title={t("team.overview.recentProcesses")}
            link={{
              href: `${base}/processes`,
              label: t("team.overview.showAll"),
            }}
          >
            {data.recentProcesses.length > 0 ? (
              <ul className="divide-y overflow-hidden rounded-lg border">
                {data.recentProcesses.map((process) => (
                  <ProcessRow key={process.id} process={process} />
                ))}
              </ul>
            ) : (
              <PanelEmpty>{t("team.processes.empty.title")}</PanelEmpty>
            )}
          </Panel>

          <Panel
            title={t("team.overview.openProjects")}
            link={{
              href: `${base}/projects`,
              label: t("team.overview.showAll"),
            }}
          >
            {data.projects.length > 0 ? (
              <ul className="divide-y overflow-hidden rounded-lg border">
                {data.projects.map((project) => (
                  <ProjectRow key={project.id} project={project} />
                ))}
              </ul>
            ) : (
              <PanelEmpty>{t("team.projects.empty.title")}</PanelEmpty>
            )}
          </Panel>
        </>
      )}

      {showModal && (
        <CreateTaskByTemplateDialog
          open={showModal}
          setOpen={setShowModal}
          onCreate={(instance) => {
            router.push(`${base}/processes/${instance.id}`);
          }}
        />
      )}
    </div>
  );
}

function StatTile({
  href,
  icon,
  label,
  value,
  hint,
  warning = false,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  value: number;
  hint: string;
  warning?: boolean;
}) {
  const format = useFormatter();
  return (
    <Link
      href={href}
      className="group bg-card hover:border-foreground/20 focus-visible:ring-ring/50 flex flex-col gap-3 rounded-xl border p-4 transition-colors outline-none focus-visible:ring-[3px] sm:p-5"
    >
      <span className="text-muted-foreground flex items-center gap-2 text-sm [&_svg]:size-4">
        <span aria-hidden="true">{icon}</span>
        <span className="truncate">{label}</span>
      </span>
      <span className="font-display text-3xl leading-none font-semibold tabular-nums">
        {format.number(value)}
      </span>
      <span
        className={cn(
          "flex items-center gap-1 text-xs",
          warning ? "text-signal-foreground" : "text-muted-foreground",
        )}
      >
        {warning && (
          <IconAlertTriangle aria-hidden="true" className="size-3.5 shrink-0" />
        )}
        <span className="truncate">{hint}</span>
      </span>
    </Link>
  );
}

function Panel({
  title,
  description,
  link,
  className,
  children,
}: {
  title: string;
  description?: string;
  link?: { href: string; label: string };
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("flex min-w-0 flex-col", className)}>
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold">{title}</h2>
          {description && (
            <p className="text-muted-foreground text-xs">{description}</p>
          )}
        </div>
        {link && (
          <Link
            href={link.href}
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 inline-flex shrink-0 items-center gap-1 rounded-sm text-sm transition-colors outline-none focus-visible:ring-[3px]"
          >
            {link.label}
            <IconArrowRight aria-hidden="true" className="size-4" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

function PanelEmpty({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-muted-foreground flex flex-1 items-center justify-center rounded-lg border border-dashed px-4 py-8 text-center text-sm">
      {children}
    </p>
  );
}

/** Started vs. completed processes per week, as paired bars. */
function ActivityChart({ weeks }: { weeks: ActivityWeek[] }) {
  const t = useTranslations();
  const format = useFormatter();
  const max = Math.max(1, ...weeks.flatMap((w) => [w.started, w.completed]));
  const totals = weeks.reduce(
    (sum, w) => ({
      started: sum.started + w.started,
      completed: sum.completed + w.completed,
    }),
    { started: 0, completed: 0 },
  );
  const weekLabel = (week: ActivityWeek) =>
    format.dateTime(week.start, { day: "numeric", month: "short" });

  const series = [
    {
      key: "started" as const,
      label: t("team.overview.activity.started"),
      color: "bg-chart-2",
    },
    {
      key: "completed" as const,
      label: t("team.overview.activity.completed"),
      color: "bg-chart-1",
    },
  ];

  return (
    <div className="bg-card flex flex-1 flex-col gap-4 rounded-lg border p-4">
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
        {series.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={cn("size-2.5 rounded-[2px]", s.color)}
            />
            <span className="text-muted-foreground">{s.label}</span>
            <span className="font-medium tabular-nums">
              {format.number(totals[s.key])}
            </span>
          </li>
        ))}
      </ul>

      <div aria-hidden="true" className="flex flex-col gap-1.5">
        <div className="relative flex h-36 items-end gap-1 border-b">
          <span className="text-muted-foreground pointer-events-none absolute -top-1 right-0 text-[10px] tabular-nums">
            {format.number(max)}
          </span>
          <span className="border-foreground/10 pointer-events-none absolute inset-x-0 top-0 border-t border-dashed" />
          {weeks.map((week) => (
            <Tooltip key={week.start.getTime()}>
              <TooltipTrigger asChild>
                <div className="hover:bg-muted/60 flex h-full flex-1 items-end justify-center gap-0.5 rounded-t-sm px-1 transition-colors">
                  {series.map((s) => (
                    <span
                      key={s.key}
                      className={cn(
                        "w-full max-w-4 rounded-t-[4px]",
                        s.color,
                        week[s.key] === 0 && "opacity-0",
                      )}
                      style={{
                        height: `${(week[s.key] / max) * 100}%`,
                        minHeight: week[s.key] > 0 ? 2 : 0,
                      }}
                    />
                  ))}
                </div>
              </TooltipTrigger>
              <TooltipContent side="top" sideOffset={4}>
                <p className="font-medium">
                  {t("team.overview.activity.weekOf", {
                    date: weekLabel(week),
                  })}
                </p>
                {series.map((s) => (
                  <p key={s.key} className="tabular-nums">
                    {s.label}: {week[s.key]}
                  </p>
                ))}
              </TooltipContent>
            </Tooltip>
          ))}
        </div>
        <div className="flex gap-1">
          {weeks.map((week, index) => (
            <span
              key={week.start.getTime()}
              className={cn(
                "text-muted-foreground flex-1 truncate text-center text-[10px]",
                // every other label on narrow screens to avoid collisions
                index % 2 === 1 && "max-sm:invisible",
              )}
            >
              {weekLabel(week)}
            </span>
          ))}
        </div>
      </div>

      <table className="sr-only">
        <caption>{t("team.overview.activity.title")}</caption>
        <thead>
          <tr>
            <th scope="col">{t("team.overview.activity.week")}</th>
            {series.map((s) => (
              <th key={s.key} scope="col">
                {s.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week.start.getTime()}>
              <th scope="row">{weekLabel(week)}</th>
              <td>{week.started}</td>
              <td>{week.completed}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-28 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-5">
        <Skeleton className="h-56 rounded-lg lg:col-span-2" />
        <Skeleton className="h-56 rounded-lg lg:col-span-3" />
      </div>
      <Skeleton className="h-48 rounded-lg" />
    </div>
  );
}
