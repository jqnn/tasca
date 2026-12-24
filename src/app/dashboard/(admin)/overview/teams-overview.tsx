"use client";

import * as React from "react";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { IconSearch, IconUsersGroup } from "@tabler/icons-react";
import { api } from "~/trpc/react";
import { Input } from "~/components/ui/input";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Skeleton } from "~/components/ui/skeleton";
import {
  CellText,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/table/table";
import { QueryView } from "~/components/query-view";
import { EmptyState, NoMatches } from "~/components/ui/empty-state";
import { matchesQuery } from "~/components/list-toolbar";
import { Section } from "~/app/dashboard/(admin)/overview/section";

type Scope = "shared" | "all";

export function TeamsOverview() {
  const t = useTranslations();
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const [scope, setScope] = React.useState<Scope>("shared");
  const [search, setSearch] = React.useState("");

  const query = api.admin.teams.useQuery(
    { includePersonal: scope === "all" },
    { placeholderData: (previous) => previous },
  );

  const teams = query.data?.filter((team) =>
    matchesQuery(
      search,
      team.name,
      team.owner?.userName,
      team.owner?.displayName,
    ),
  );

  const openDone = (value: { open: number; completed: number }) =>
    t("admin.teams.openDone", value);

  return (
    <Section
      title={t("admin.teams.title")}
      description={t("admin.teams.description")}
      actions={
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-64">
            <IconSearch
              aria-hidden="true"
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
            />
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("admin.teams.search")}
              aria-label={t("admin.teams.search")}
              className="pl-9"
            />
          </div>
          <SegmentedControl
            label={t("admin.teams.scope")}
            value={scope}
            onValueChange={setScope}
            options={[
              { value: "shared", label: t("admin.teams.shared") },
              { value: "all", label: t("admin.teams.all") },
            ]}
            className="self-start sm:self-auto"
          />
        </div>
      }
    >
      <QueryView
        query={query}
        errorTitle={t("admin.teams.loadError")}
        loading={<TeamsTableSkeleton />}
      >
        {(data) => {
          if (!teams || teams.length === 0) {
            // the teams for the new scope are still on their way
            if (query.isPlaceholderData) return <TeamsTableSkeleton />;
            return data.length === 0 ? (
              <EmptyState
                icon={<IconUsersGroup />}
                title={t("admin.teams.empty")}
              />
            ) : (
              <NoMatches query={search} onClear={() => setSearch("")} />
            );
          }
          return (
            <div className="overflow-hidden rounded-lg border">
              <Table>
                <TeamsTableHead />
                <TableBody>
                  {teams.map((team) => (
                    <TableRow key={team.id}>
                      <TableCell>
                        <div className="flex items-center gap-2 font-medium">
                          <CellText>{team.name}</CellText>
                          {team.personal && (
                            <span className="bg-muted text-muted-foreground rounded px-1.5 py-0.5 text-[11px] font-medium">
                              {t("admin.teams.personal")}
                            </span>
                          )}
                        </div>
                        {team.pendingInvites > 0 && (
                          <div className="text-muted-foreground text-xs">
                            {t("admin.teams.invites", {
                              count: team.pendingInvites,
                            })}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        <CellText>
                          {team.owner
                            ? (team.owner.displayName ?? team.owner.userName)
                            : t("common.unknown")}
                        </CellText>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {team.members}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {team.templates}
                      </TableCell>
                      <TableCell className="whitespace-nowrap tabular-nums">
                        {openDone(team.processes)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap tabular-nums">
                        {openDone(team.projects)}
                      </TableCell>
                      <TableCell className="text-muted-foreground whitespace-nowrap">
                        {team.lastActivity ? (
                          <time
                            dateTime={team.lastActivity.toISOString()}
                            title={format.dateTime(team.lastActivity, {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })}
                          >
                            {format.relativeTime(team.lastActivity, now)}
                          </time>
                        ) : (
                          t("admin.teams.noActivity")
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          );
        }}
      </QueryView>
    </Section>
  );
}

function TeamsTableHead() {
  const t = useTranslations();
  return (
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead>{t("admin.teams.columns.team")}</TableHead>
        <TableHead>{t("admin.teams.columns.owner")}</TableHead>
        <TableHead className="text-right">
          {t("admin.teams.columns.members")}
        </TableHead>
        <TableHead className="text-right">
          {t("admin.teams.columns.templates")}
        </TableHead>
        <TableHead>{t("admin.teams.columns.processes")}</TableHead>
        <TableHead>{t("admin.teams.columns.projects")}</TableHead>
        <TableHead>{t("admin.teams.columns.lastActivity")}</TableHead>
      </TableRow>
    </TableHeader>
  );
}

/** Rows below the real column headers. */
function TeamsTableSkeleton() {
  return (
    <div className="overflow-hidden rounded-lg border" aria-busy="true">
      <Table>
        <TeamsTableHead />
        <TableBody>
          {[0, 1, 2, 3].map((row) => (
            <TableRow key={row} className="hover:bg-transparent">
              {[0, 1, 2, 3, 4, 5, 6].map((column) => (
                <TableCell key={column}>
                  <Skeleton className="h-4 w-20" />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
