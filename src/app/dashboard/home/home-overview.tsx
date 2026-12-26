"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { Role, TeamRole } from "@prisma/client";
import {
  IconBulb,
  IconChecklist,
  IconChevronRight,
  IconCircleCheck,
  IconFolder,
  IconListCheck,
  IconMailOpened,
  IconShieldCheck,
  IconSquareCheck,
  IconTemplate,
  IconUser,
  IconUsersGroup,
} from "@tabler/icons-react";
import { api } from "~/trpc/react";
import { Button } from "~/components/ui/button";
import { ListSkeleton } from "~/components/list-toolbar";
import { QueryView } from "~/components/query-view";
import { PageHeader } from "~/components/ui/site-header";
import {
  ProcessRow,
  ProcessRowSkeleton,
  processTitle,
} from "~/components/cards/process-row";
import { DueBadge } from "~/components/instance/process-people";
import { processPath, projectTaskPath, stepPath } from "~/lib/links";
import type { RouterOutputs } from "~/trpc/react";
import {
  CompactRowSkeleton,
  Panel,
  PanelEmpty,
  StatTile,
} from "~/components/overview/overview-parts";
import {
  OVERVIEW_COMPLETED_DAYS,
  OVERVIEW_STALE_DAYS,
} from "~/lib/team-overview";
import type { MessageKey } from "~/lib/i18n";

const GLOBAL_ROLE_LABEL: Record<Role, MessageKey> = {
  ADMINISTRATOR: "common.roles.administrator",
  OPERATOR: "common.roles.operator",
  USER: "common.roles.user",
};

const GLOBAL_ROLE_TEXT: Record<Role, MessageKey> = {
  ADMINISTRATOR: "home.permissions.global.administrator",
  OPERATOR: "home.permissions.global.operator",
  USER: "home.permissions.global.user",
};

const TEAM_ROLES: { role: TeamRole; label: MessageKey; text: MessageKey }[] = [
  {
    role: "MEMBER",
    label: "common.roles.member",
    text: "home.permissions.team.member",
  },
  {
    role: "ADMINISTRATOR",
    label: "common.roles.administrator",
    text: "home.permissions.team.administrator",
  },
  {
    role: "OWNER",
    label: "common.roles.owner",
    text: "home.permissions.team.owner",
  },
];

const TEAM_ROLE_LABEL = Object.fromEntries(
  TEAM_ROLES.map(({ role, label }) => [role, label]),
) as Record<TeamRole, MessageKey>;

/** The general landing page: own work across all teams plus a short guide. */
export function HomeOverview({ name }: { name: string }) {
  const t = useTranslations();
  const overview = api.home.overview.useQuery();

  return (
    <div className="flex w-full flex-col gap-8">
      <PageHeader
        title={name ? t("home.title", { name }) : t("common.sidebar.home")}
        description={t("home.description")}
        className="pb-0"
      />

      <QueryView
        query={overview}
        errorTitle={t("home.loadError")}
        loading={<HomeBoxes data={undefined} />}
        className="flex flex-col gap-8"
      >
        {(data) => <HomeBoxes data={data} />}
      </QueryView>
    </div>
  );
}

/**
 * All boxes of the page. While `data` is missing they keep their labels and
 * show placeholders only for what is not known yet.
 */
export function HomeBoxes({
  data,
}: {
  data: RouterOutputs["home"]["overview"] | undefined;
}) {
  const t = useTranslations();
  const counts = data?.counts;

  return (
    <div className="flex flex-col gap-8" aria-busy={!data || undefined}>
      {data && data.counts.invites > 0 && (
        <InviteNotice
          count={data.counts.invites}
          teams={data.invites.map((invite) => invite.team.name)}
        />
      )}

      <section
        aria-label={t("home.figures")}
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <StatTile
          href="#my-work"
          icon={<IconUser />}
          label={t("home.stats.myWork")}
          value={counts?.myWork}
          hint={
            data &&
            t("home.stats.myTasksHint", {
              count: data.teams.filter((team) => team.myWork > 0).length,
            })
          }
        />
        <StatTile
          href="#my-teams"
          icon={<IconChecklist />}
          label={t("home.stats.openProcesses")}
          value={counts?.openProcesses}
          hint={
            counts &&
            (counts.staleProcesses > 0
              ? t("team.overview.stats.stale", {
                  count: counts.staleProcesses,
                  days: OVERVIEW_STALE_DAYS,
                })
              : t("team.overview.stats.noneStale"))
          }
          warning={(counts?.staleProcesses ?? 0) > 0}
        />
        <StatTile
          icon={<IconCircleCheck />}
          label={t("home.stats.completed")}
          value={counts?.completedProcesses}
          hint={t("team.overview.stats.lastDays", {
            days: OVERVIEW_COMPLETED_DAYS,
          })}
        />
        <StatTile
          href="#my-teams"
          icon={<IconFolder />}
          label={t("home.stats.openProjects")}
          value={counts?.openProjects}
          hint={
            counts &&
            (counts.unassignedTasks > 0
              ? t("team.overview.stats.unassigned", {
                  count: counts.unassignedTasks,
                })
              : t("team.overview.stats.allAssigned"))
          }
          warning={(counts?.unassignedTasks ?? 0) > 0}
        />
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <Panel
          id="my-work"
          title={t("home.myWork.title")}
          description={t("home.myWork.description")}
          className="scroll-mt-20 lg:col-span-3"
        >
          {!data ? (
            <ListSkeleton row={<CompactRowSkeleton />} />
          ) : data.myWork.length > 0 ? (
            <ul className="divide-y overflow-hidden rounded-lg border">
              {data.myWork.map((item) => (
                <MyWorkRow key={myWorkKey(item)} item={item} />
              ))}
            </ul>
          ) : (
            <PanelEmpty>{t("home.myWork.empty")}</PanelEmpty>
          )}
          {data && data.counts.myWork > data.myWork.length && (
            <p className="text-muted-foreground mt-2 text-xs">
              {t("team.overview.more", {
                count: data.counts.myWork - data.myWork.length,
              })}
            </p>
          )}
        </Panel>

        <Panel
          id="my-teams"
          title={t("home.teams.title")}
          description={t("home.teams.description")}
          link={{
            href: "/dashboard/teams",
            label: t("team.overview.showAll"),
          }}
          className="scroll-mt-20 lg:col-span-2"
        >
          {!data ? (
            <ListSkeleton row={<CompactRowSkeleton />} />
          ) : data.teams.length > 0 ? (
            <ul className="divide-y overflow-hidden rounded-lg border">
              {data.teams.map((team) => (
                <li key={team.id}>
                  <Link
                    href={`/dashboard/teams/${team.id}/overview`}
                    className="group hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-ring/50 flex items-center gap-3 px-4 py-3 transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
                  >
                    {/* the badge wraps below the text when space runs out */}
                    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
                      <span className="min-w-0 flex-1 basis-48">
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="line-clamp-2 min-w-0 text-sm font-medium wrap-anywhere">
                            {team.personal
                              ? t("team.list.personal")
                              : team.name}
                          </span>
                          {!team.personal && (
                            <span className="bg-muted text-muted-foreground shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium">
                              {t(TEAM_ROLE_LABEL[team.role])}
                            </span>
                          )}
                        </span>
                        <span className="text-muted-foreground block truncate text-xs">
                          {t("home.teams.processes", {
                            count: team.openProcesses,
                          })}{" "}
                          ·{" "}
                          {t("home.teams.projects", {
                            count: team.openProjects,
                          })}
                        </span>
                      </span>
                      {team.myWork > 0 && (
                        <span className="bg-signal-soft text-signal-foreground shrink-0 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums">
                          {t("home.teams.myWork", { count: team.myWork })}
                        </span>
                      )}
                    </span>
                    <IconChevronRight
                      aria-hidden="true"
                      className="text-muted-foreground/60 group-hover:text-foreground size-4 shrink-0 transition-colors"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <PanelEmpty>{t("home.teams.empty")}</PanelEmpty>
          )}
        </Panel>
      </div>

      <Panel
        title={t("home.myProcesses.title")}
        description={t("home.myProcesses.description")}
      >
        {!data ? (
          <ListSkeleton row={<ProcessRowSkeleton />} />
        ) : data.myProcesses.length > 0 ? (
          <ul className="divide-y overflow-hidden rounded-lg border">
            {data.myProcesses.map((process) => (
              <ProcessRow key={process.id} process={process} />
            ))}
          </ul>
        ) : (
          <PanelEmpty>{t("home.myProcesses.empty")}</PanelEmpty>
        )}
        {data && data.counts.myProcesses > data.myProcesses.length && (
          <p className="text-muted-foreground mt-2 text-xs">
            {t("team.overview.more", {
              count: data.counts.myProcesses - data.myProcesses.length,
            })}
          </p>
        )}
      </Panel>

      {data && <Guide role={data.role} />}
    </div>
  );
}

type MyWorkItem = RouterOutputs["home"]["overview"]["myWork"][number];

function myWorkKey(item: MyWorkItem) {
  switch (item.kind) {
    case "process":
      return `process-${item.process.id}`;
    case "step":
      return `step-${item.step.id}`;
    case "task":
      return `task-${item.task.id}`;
  }
}

/** An assigned process, step or project task with its team and due date. */
function MyWorkRow({ item }: { item: MyWorkItem }) {
  const t = useTranslations();
  const teamName = (team: { name: string; personal: boolean }) =>
    team.personal ? t("team.list.personal") : team.name;

  const describe = () => {
    switch (item.kind) {
      case "process": {
        const { process } = item;
        return {
          href: processPath(process.teamId, process.id),
          icon: <IconChecklist />,
          kind: t("home.myWork.process"),
          title: processTitle(process)?.value ?? process.template.name,
          context: [process.template.name, teamName(process.team)],
          dueDate: process.dueDate,
        };
      }
      case "step": {
        const { step, more } = item;
        const process = step.instance;
        return {
          href: stepPath(process.teamId, process.id, step.id),
          icon: <IconSquareCheck />,
          kind: t("home.myWork.step"),
          title: step.title,
          context: [
            ...(more > 0 ? [t("home.myWork.moreSteps", { count: more })] : []),
            processTitle(process)?.value ?? process.template.name,
            teamName(process.team),
          ],
          dueDate: step.dueDate,
        };
      }
      case "task": {
        const { task } = item;
        return {
          href: projectTaskPath(task.project.teamId, task.project.id, task.id),
          icon: <IconListCheck />,
          kind: t("home.myWork.task"),
          title: task.task,
          context: [task.project.name, teamName(task.project.team)],
          dueDate: task.dueDate,
        };
      }
    }
  };
  const row = describe();

  return (
    <li>
      <Link
        href={row.href}
        className="hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-ring/50 flex items-center gap-3 px-4 py-3 transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
      >
        <span
          role="img"
          aria-label={row.kind}
          title={row.kind}
          className="bg-muted text-muted-foreground grid size-7 shrink-0 place-items-center rounded-md [&_svg]:size-4"
        >
          {row.icon}
        </span>
        {/* the badge wraps below the text when space runs out */}
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="min-w-0 flex-1 basis-48">
            <span className="line-clamp-2 text-sm font-medium wrap-anywhere">
              {row.title}
            </span>
            <span className="text-muted-foreground block truncate text-xs">
              {row.context.join(" · ")}
            </span>
          </span>
          <DueBadge dueDate={row.dueDate} open />
        </span>
      </Link>
    </li>
  );
}

function InviteNotice({ count, teams }: { count: number; teams: string[] }) {
  const t = useTranslations();
  return (
    <aside className="bg-signal-soft/60 border-signal/40 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border p-4 sm:p-5">
      <span
        aria-hidden="true"
        className="bg-signal-soft text-signal-foreground grid size-10 shrink-0 place-items-center rounded-full [&_svg]:size-5"
      >
        <IconMailOpened />
      </span>
      <div className="min-w-0 flex-1 basis-56">
        <p className="font-display font-semibold">
          {t("home.invites.title", { count })}
        </p>
        <p className="text-muted-foreground text-sm">
          {t("home.invites.description", { teams: teams.join(", ") })}
        </p>
      </div>
      <Button asChild>
        <Link href="/dashboard/invites">{t("home.invites.action")}</Link>
      </Button>
    </aside>
  );
}

/** Static primer on the concepts and the caller's permissions. */
function Guide({ role }: { role: Role }) {
  const t = useTranslations();

  const concepts = [
    { key: "teams", icon: <IconUsersGroup /> },
    { key: "templates", icon: <IconTemplate /> },
    { key: "processes", icon: <IconListCheck /> },
    { key: "projects", icon: <IconFolder /> },
  ] as const;

  return (
    <section aria-labelledby="home-guide" className="flex flex-col gap-4">
      <div>
        <h2
          id="home-guide"
          className="font-display text-lg font-semibold tracking-tight"
        >
          {t("home.guide.title")}
        </h2>
        <p className="text-muted-foreground mt-0.5 text-sm">
          {t("home.guide.description")}
        </p>
      </div>

      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {concepts.map((concept) => (
          <li
            key={concept.key}
            className="bg-card flex flex-col gap-2 rounded-xl border p-4 sm:p-5"
          >
            <span
              aria-hidden="true"
              className="bg-muted text-muted-foreground grid size-9 place-items-center rounded-lg [&_svg]:size-[18px]"
            >
              {concept.icon}
            </span>
            <h3 className="font-display text-base font-semibold">
              {t(`home.guide.${concept.key}.title`)}
            </h3>
            <p className="text-muted-foreground text-sm text-pretty">
              {t(`home.guide.${concept.key}.text`)}
            </p>
          </li>
        ))}
      </ul>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="bg-card flex flex-col gap-4 rounded-xl border p-4 sm:p-5">
          <h3 className="font-display flex items-center gap-2 text-base font-semibold">
            <IconShieldCheck
              aria-hidden="true"
              className="text-muted-foreground size-[18px]"
            />
            {t("home.permissions.title")}
          </h3>
          <div>
            <p className="text-muted-foreground text-xs">
              {t("home.permissions.role")}
            </p>
            <p className="mt-0.5 text-sm">
              <span className="font-medium">{t(GLOBAL_ROLE_LABEL[role])}</span>
              {" – "}
              {t(GLOBAL_ROLE_TEXT[role])}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground mb-1.5 text-xs">
              {t("home.permissions.teamRoles")}
            </p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              {TEAM_ROLES.map(({ role: teamRole, label, text }) => (
                <React.Fragment key={teamRole}>
                  <dt className="font-medium">{t(label)}</dt>
                  <dd className="text-muted-foreground">{t(text)}</dd>
                </React.Fragment>
              ))}
            </dl>
          </div>
        </div>

        <div className="bg-card flex flex-col gap-4 rounded-xl border p-4 sm:p-5">
          <h3 className="font-display flex items-center gap-2 text-base font-semibold">
            <IconBulb
              aria-hidden="true"
              className="text-muted-foreground size-[18px]"
            />
            {t("home.tips.title")}
          </h3>
          <ul className="flex flex-col gap-2 text-sm">
            {[
              t("home.tips.autosave"),
              t("home.tips.stale", { days: OVERVIEW_STALE_DAYS }),
              t("home.tips.theme"),
            ].map((tip) => (
              <li key={tip} className="flex gap-2.5">
                <span
                  aria-hidden="true"
                  className="bg-primary mt-2 size-1.5 shrink-0 rounded-full"
                />
                <span className="text-muted-foreground">{tip}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
