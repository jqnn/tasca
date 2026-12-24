"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { IconPlus, IconUsersGroup } from "@tabler/icons-react";
import { api, type RouterOutputs } from "~/trpc/react";
import { Button } from "~/components/ui/button";
import CreateTeamDialog from "~/app/dashboard/teams/(dialogs)/create-team";
import {
  TeamCardComponent,
  TeamCardSkeleton,
} from "~/components/cards/team-card";
import { PageHeader } from "~/components/ui/site-header";
import { EmptyState } from "~/components/ui/empty-state";
import { QueryView } from "~/components/query-view";

const GRID = "grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3";

export function TeamGridSkeleton() {
  return (
    <div className={GRID} aria-busy="true">
      {Array.from({ length: 3 }, (_, index) => (
        <TeamCardSkeleton key={index} />
      ))}
    </div>
  );
}

/** Personal team first, then alphabetically. */
function sortTeams(memberships: RouterOutputs["team"]["findAll"]) {
  return [...memberships].sort(
    (a, b) =>
      Number(b.team.personal) - Number(a.team.personal) ||
      a.team.name.localeCompare(b.team.name),
  );
}

export function TeamList() {
  const t = useTranslations();
  const [showCreating, setShowCreating] = React.useState(false);
  const router = useRouter();

  const { data: canCreate = false } = api.team.canCreate.useQuery();
  const teams = api.team.findAll.useQuery();

  const createButton = canCreate ? (
    <Button onClick={() => setShowCreating(true)}>
      <IconPlus aria-hidden="true" />
      {t("team.list.new")}
    </Button>
  ) : null;

  return (
    <div className="w-full">
      <PageHeader
        title={t("common.sidebar.teams")}
        description={t("team.list.description")}
        actions={createButton}
      />

      <QueryView
        query={teams}
        errorTitle={t("team.loadError.teams")}
        loading={<TeamGridSkeleton />}
      >
        {(memberships) =>
          memberships.length > 0 ? (
            <ul className={GRID}>
              {sortTeams(memberships).map((membership) => (
                <li key={membership.team.id}>
                  <TeamCardComponent team={membership.team} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={<IconUsersGroup />}
              title={t("team.list.empty.title")}
              description={t("team.list.empty.description")}
              action={createButton}
            />
          )
        }
      </QueryView>

      {canCreate && showCreating && (
        <CreateTeamDialog
          open={showCreating}
          setOpen={setShowCreating}
          onCreate={(team) => {
            router.push(`/dashboard/teams/${team.id}/overview`);
          }}
        />
      )}
    </div>
  );
}
