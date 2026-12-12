"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { IconPlus, IconUsersGroup } from "@tabler/icons-react";
import { api } from "~/trpc/react";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import CreateTeamDialog from "~/app/dashboard/teams/(dialogs)/create-team";
import { TeamCardComponent } from "~/components/cards/team-card";
import { PageHeader } from "~/components/ui/site-header";
import { EmptyState } from "~/components/ui/empty-state";

export function TeamList() {
  const t = useTranslations();
  const [showCreating, setShowCreating] = React.useState(false);
  const router = useRouter();

  const { data: role, status: roleStatus } = api.user.getRole.useQuery();
  const { data: teams, status } = api.team.findAll.useQuery();

  const canCreate = roleStatus === "success" && role !== "USER";

  // personal team first, then alphabetically
  const sorted = [...(teams ?? [])].sort(
    (a, b) =>
      Number(b.team.personal) - Number(a.team.personal) ||
      a.team.name.localeCompare(b.team.name),
  );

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

      {status !== "success" ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-36 w-full rounded-xl" />
          ))}
        </div>
      ) : sorted.length > 0 ? (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {sorted.map((membership) => (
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
      )}

      {canCreate && showCreating && (
        <CreateTeamDialog
          open={showCreating}
          setOpen={setShowCreating}
          onCreate={(team) => {
            router.push(`/dashboard/teams/${team.id}/processes`);
          }}
        />
      )}
    </div>
  );
}
