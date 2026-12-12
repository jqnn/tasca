"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { IconFolder, IconPlus } from "@tabler/icons-react";
import { api } from "~/trpc/react";
import { Button } from "~/components/ui/button";
import { useTeam } from "~/context/TeamProvider";
import { ProjectRow } from "~/components/cards/project-row";
import CreateProjectDialog from "~/app/dashboard/teams/[id]/(users)/projects/(dialogs)/create-project";
import { PageHeader } from "~/components/ui/site-header";
import { EmptyState } from "~/components/ui/empty-state";
import {
  ListSkeleton,
  ListToolbar,
  type ListScope,
  matchesQuery,
} from "~/components/list-toolbar";

export function TeamProjectsTable() {
  const t = useTranslations();
  const team = useTeam();
  const [showModal, setShowModal] = React.useState(false);
  const [scope, setScope] = React.useState<ListScope>("open");
  const [filter, setFilter] = React.useState("");

  const router = useRouter();

  const { data, status } = api.teamProjects.findAll.useQuery({
    teamId: team.team.id,
    completed: scope === "all",
  });

  const projects = (data ?? []).filter((project) =>
    matchesQuery(filter, project.name, project.description),
  );

  const createButton = (
    <Button onClick={() => setShowModal(true)}>
      <IconPlus aria-hidden="true" />
      {t("team.projects.new")}
    </Button>
  );

  return (
    <div className="w-full">
      <PageHeader
        title={t("team.navigation.projects")}
        description={t("team.projects.description")}
        actions={createButton}
      />

      <ListToolbar
        search={filter}
        onSearchChange={setFilter}
        searchPlaceholder={t("team.filter.project")}
        scope={scope}
        onScopeChange={setScope}
      />

      {status !== "success" ? (
        <ListSkeleton />
      ) : projects.length > 0 ? (
        <ul className="divide-y overflow-hidden rounded-lg border">
          {projects.map((project) => (
            <ProjectRow key={project.id} project={project} />
          ))}
        </ul>
      ) : filter.trim() ? (
        <EmptyState
          title={t("components.list.noMatches.title")}
          description={t("components.list.noMatches.description", {
            query: filter.trim(),
          })}
        />
      ) : (
        <EmptyState
          icon={<IconFolder />}
          title={t("team.projects.empty.title")}
          description={t("team.projects.empty.description")}
          action={createButton}
        />
      )}

      {showModal && (
        <CreateProjectDialog
          open={showModal}
          setOpen={setShowModal}
          onCreate={(project) => {
            router.push(
              `/dashboard/teams/${team.team.id}/projects/${project.id}`,
            );
          }}
        />
      )}
    </div>
  );
}
