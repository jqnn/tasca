"use client";

import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  IconActivity,
  IconAlertTriangle,
  IconChecklist,
  IconCircleCheck,
  IconClockHour4,
  IconFolders,
  IconLogin,
  IconTemplate,
  IconUserCheck,
  IconUsers,
} from "@tabler/icons-react";
import type { Role } from "@prisma/client";
import { api, type RouterOutputs } from "~/trpc/react";
import { Skeleton } from "~/components/ui/skeleton";
import { QueryView } from "~/components/query-view";
import { formatCount } from "~/lib/format-count";
import { beautifyRole, cn } from "~/lib/utils";
import type { Translator } from "~/lib/i18n";
import { STALE_PROCESS_DAYS } from "~/lib/validators";
import { Panel, PanelTitle } from "~/app/dashboard/(admin)/overview/section";

type Stats = RouterOutputs["admin"]["stats"];

const HOUR_MS = 60 * 60 * 1000;
/** Failed sign-ins per day above which the dashboard raises a hint. */
const FAILED_LOGIN_THRESHOLD = 10;

function formatDuration(t: Translator, ms: number) {
  if (ms < HOUR_MS) {
    return t("admin.kpi.durationValue.minutes", {
      count: Math.max(1, Math.round(ms / 60_000)),
    });
  }
  if (ms < 48 * HOUR_MS) {
    return t("admin.kpi.durationValue.hours", {
      count: Math.round(ms / HOUR_MS),
    });
  }
  return t("admin.kpi.durationValue.days", {
    count: Math.round(ms / (24 * HOUR_MS)),
  });
}

export function AdminStats() {
  const t = useTranslations("admin.kpi");
  const stats = api.admin.stats.useQuery();

  return (
    <QueryView
      query={stats}
      errorTitle={t("loadError")}
      loading={<StatsBoxes stats={undefined} />}
    >
      {(data) => <StatsBoxes stats={data} />}
    </QueryView>
  );
}

/** All figures; without `stats` the labels with placeholders for the values. */
export function StatsBoxes({ stats }: { stats: Stats | undefined }) {
  const t = useTranslations("admin");

  return (
    <div className="flex flex-col gap-4" aria-busy={!stats || undefined}>
      <KpiGrid stats={stats} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {stats ? (
          <>
            <ActivityChart stats={stats} className="lg:col-span-2" />
            <div className="flex flex-col gap-4">
              <Attention stats={stats} />
              <UsersPanel stats={stats} />
            </div>
          </>
        ) : (
          <>
            <Panel className="flex flex-col gap-4 lg:col-span-2">
              <PanelTitle>{t("activity.title")}</PanelTitle>
              <Skeleton className="h-44 w-full" />
              <Skeleton className="h-4 w-64 max-w-full" />
            </Panel>
            <div className="flex flex-col gap-4">
              <Panel className="flex flex-col gap-3">
                <PanelTitle>{t("health.title")}</PanelTitle>
                <Skeleton className="h-5 w-full" />
              </Panel>
              <Panel className="flex flex-col gap-4">
                <PanelTitle>{t("users.title")}</PanelTitle>
                <Skeleton className="h-24 w-full" />
              </Panel>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Kpi({
  icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: ReactNode;
  label: string;
  /** `undefined` while loading. */
  value: ReactNode;
  hint: string | undefined;
  tone?: "warning";
}) {
  return (
    <div className="bg-card flex flex-col rounded-xl border p-4">
      <div className="text-muted-foreground flex items-center gap-2 text-sm [&_svg]:size-4">
        <span aria-hidden="true">{icon}</span>
        <span className="min-w-0 wrap-anywhere">{label}</span>
      </div>
      <div className="font-display mt-2 text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">
        {value ?? (
          <span className="flex h-[1lh] items-center">
            <Skeleton className="h-[0.8em] w-16" />
          </span>
        )}
      </div>
      <div
        className={cn(
          "mt-1 text-xs",
          tone === "warning"
            ? "text-signal-foreground font-medium"
            : "text-muted-foreground",
        )}
      >
        {hint ?? (
          <span className="flex h-[1lh] items-center">
            <Skeleton className="h-3 w-24" />
          </span>
        )}
      </div>
    </div>
  );
}

function KpiGrid({ stats }: { stats: Stats | undefined }) {
  const t = useTranslations();
  const format = useFormatter();
  const n = (value: number) => formatCount(format, value);

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Kpi
        icon={<IconUsers />}
        label={t("admin.kpi.users")}
        value={stats && n(stats.users.total)}
        hint={stats && t("admin.kpi.usersHint", { count: stats.users.new })}
      />
      <Kpi
        icon={<IconUserCheck />}
        label={t("admin.kpi.activeUsers")}
        value={stats && n(stats.users.active)}
        hint={stats && t("admin.kpi.activeUsersHint")}
      />
      <Kpi
        icon={<IconFolders />}
        label={t("admin.kpi.teams")}
        value={stats && n(stats.teams.shared)}
        hint={
          stats && t("admin.kpi.teamsHint", { count: stats.teams.personal })
        }
      />
      <Kpi
        icon={<IconLogin />}
        label={t("admin.kpi.logins")}
        value={stats && n(stats.logins.succeeded)}
        hint={
          stats && t("admin.kpi.loginsHint", { count: stats.logins.failed })
        }
        tone={(stats?.logins.failed ?? 0) > 0 ? "warning" : undefined}
      />
      <Kpi
        icon={<IconChecklist />}
        label={t("admin.kpi.openProcesses")}
        value={stats && n(stats.processes.open)}
        hint={
          stats &&
          t("admin.kpi.openProcessesHint", {
            count: n(stats.processes.completed),
          })
        }
      />
      <Kpi
        icon={<IconActivity />}
        label={t("admin.kpi.openProjects")}
        value={stats && n(stats.projects.open)}
        hint={
          stats &&
          t("admin.kpi.openProjectsHint", {
            count: n(stats.projects.completed),
          })
        }
      />
      <Kpi
        icon={<IconTemplate />}
        label={t("admin.kpi.templates")}
        value={stats && n(stats.templates)}
        hint={
          stats && t("admin.kpi.templatesHint", { count: stats.pendingInvites })
        }
      />
      <Kpi
        icon={<IconClockHour4 />}
        label={t("admin.kpi.duration")}
        value={
          stats &&
          (stats.processes.averageDuration === null
            ? "–"
            : formatDuration(t, stats.processes.averageDuration))
        }
        hint={
          stats &&
          (stats.processes.averageDuration === null
            ? t("admin.kpi.durationEmpty")
            : t("admin.kpi.durationHint"))
        }
      />
    </div>
  );
}

function ActivityChart({
  stats,
  className,
}: {
  stats: Stats;
  className?: string;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const max = Math.max(
    1,
    ...stats.activity.map((day) => Math.max(day.created, day.completed)),
  );
  const totals = stats.activity.reduce(
    (sum, day) => ({
      created: sum.created + day.created,
      completed: sum.completed + day.completed,
    }),
    { created: 0, completed: 0 },
  );
  const dayLabel = (day: string) =>
    format.dateTime(new Date(`${day}T00:00:00Z`), {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  const first = stats.activity[0];
  const middle = stats.activity[Math.floor(stats.activity.length / 2)];
  const last = stats.activity[stats.activity.length - 1];

  return (
    <Panel className={cn("flex flex-col gap-4", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <PanelTitle>{t("admin.activity.title")}</PanelTitle>
          <p className="text-muted-foreground mt-0.5 text-sm">
            {t("admin.activity.description")}
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <Legend className="bg-chart-2" label={t("admin.activity.created")} />
          <Legend
            className="bg-chart-1"
            label={t("admin.activity.completed")}
          />
        </div>
      </div>

      <div
        role="img"
        aria-label={t("admin.activity.summary", totals)}
        className="relative flex h-44 items-end gap-[3px] border-b pt-2"
      >
        {stats.activity.map((day) => (
          <div
            key={day.day}
            title={t("admin.activity.day", {
              date: dayLabel(day.day),
              created: day.created,
              completed: day.completed,
            })}
            className="hover:bg-muted/60 flex h-full flex-1 items-end justify-center gap-px rounded-t-sm"
          >
            <ActivityBar className="bg-chart-2" value={day.created} max={max} />
            <ActivityBar
              className="bg-chart-1"
              value={day.completed}
              max={max}
            />
          </div>
        ))}
      </div>
      <div
        aria-hidden="true"
        className="text-muted-foreground -mt-2 flex justify-between text-xs tabular-nums"
      >
        <span>{first && dayLabel(first.day)}</span>
        <span>{middle && dayLabel(middle.day)}</span>
        <span>{last && dayLabel(last.day)}</span>
      </div>
      <p className="text-muted-foreground text-sm">
        {t("admin.activity.summary", totals)}
      </p>
    </Panel>
  );
}

// Bars stay narrower than their column so the hover highlight frames the pair,
// and a zero value keeps a faint baseline stub so the pair stays visibly centred.
function ActivityBar({
  className,
  value,
  max,
}: {
  className: string;
  value: number;
  max: number;
}) {
  return (
    <span
      className={cn(
        "w-[35%] max-w-2.5 rounded-t-[2px]",
        value === 0 ? "bg-muted-foreground/25 h-0.5" : className,
      )}
      style={value === 0 ? undefined : { height: `${(value / max) * 100}%` }}
    />
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="text-muted-foreground inline-flex items-center gap-1.5">
      <span
        aria-hidden="true"
        className={cn("size-2.5 rounded-sm", className)}
      />
      {label}
    </span>
  );
}

function Attention({ stats }: { stats: Stats }) {
  const t = useTranslations();

  const issues: string[] = [];
  if (stats.logins.failed >= FAILED_LOGIN_THRESHOLD) {
    issues.push(t("admin.health.failedLogins", { count: stats.logins.failed }));
  }
  for (const method of stats.authMethods) {
    if (method.type !== "LOCAL" && method.securityType === "NONE") {
      issues.push(t("admin.health.unencrypted", { name: method.description }));
    }
  }
  if (stats.users.byRole.ADMINISTRATOR === 1) {
    issues.push(t("admin.health.singleAdmin"));
  }
  if (stats.teams.withoutOwner > 0) {
    issues.push(
      t("admin.health.withoutOwner", { count: stats.teams.withoutOwner }),
    );
  }
  if (stats.processes.stale > 0) {
    issues.push(
      t("admin.health.stale", {
        count: stats.processes.stale,
        days: STALE_PROCESS_DAYS,
      }),
    );
  }

  return (
    <Panel>
      <PanelTitle>{t("admin.health.title")}</PanelTitle>
      {issues.length === 0 ? (
        <p className="text-muted-foreground mt-3 flex items-center gap-2 text-sm">
          <IconCircleCheck
            aria-hidden="true"
            className="text-primary size-4 shrink-0"
          />
          {t("admin.health.allGood")}
        </p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2.5">
          {issues.map((issue) => (
            <li key={issue} className="flex gap-2 text-sm">
              <IconAlertTriangle
                aria-hidden="true"
                className="text-signal mt-0.5 size-4 shrink-0"
              />
              <span>{issue}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

const ROLES: Role[] = ["ADMINISTRATOR", "OPERATOR", "USER"];

function UsersPanel({ stats }: { stats: Stats }) {
  const t = useTranslations();
  const total = Math.max(1, stats.users.total);

  return (
    <Panel className="flex flex-col gap-4">
      <PanelTitle>{t("admin.users.title")}</PanelTitle>

      <div>
        <h4 className="text-muted-foreground mb-2 text-xs font-medium tracking-wide uppercase">
          {t("admin.users.byRole")}
        </h4>
        <ul className="flex flex-col gap-2">
          {ROLES.map((role) => {
            const count = stats.users.byRole[role];
            return (
              <li key={role} className="text-sm">
                <div className="flex justify-between gap-2">
                  <span>{beautifyRole(t, role)}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {count}
                  </span>
                </div>
                <div className="bg-foreground/10 mt-1 h-1.5 overflow-hidden rounded-full">
                  <div
                    className="bg-primary h-full rounded-full"
                    style={{ width: `${(count / total) * 100}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <div>
        <h4 className="text-muted-foreground mb-2 text-xs font-medium tracking-wide uppercase">
          {t("admin.users.authMethods")}
        </h4>
        <ul className="divide-y text-sm">
          {stats.authMethods.map((method) => (
            <li
              key={method.id}
              className="flex items-center justify-between gap-3 py-1.5"
            >
              <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <span className="line-clamp-2 min-w-0 wrap-anywhere">
                  {method.description}
                </span>
                <span className="bg-muted text-muted-foreground shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium">
                  {method.type}
                </span>
                {method.type !== "LOCAL" && method.securityType === "NONE" && (
                  <span className="bg-signal-soft text-signal-foreground shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium">
                    {t("admin.users.unencrypted")}
                  </span>
                )}
              </span>
              <span className="text-muted-foreground shrink-0 tabular-nums">
                {t("admin.users.count", { count: method.users })}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Panel>
  );
}
