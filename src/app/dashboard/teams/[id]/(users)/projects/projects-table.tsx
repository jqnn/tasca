"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { keepPreviousData } from "@tanstack/react-query";
import { IconFolder, IconPlus } from "@tabler/icons-react";
import { api } from "~/trpc/react";
import { Button } from "~/components/ui/button";
import { useTeam } from "~/context/TeamProvider";
import { ProjectRow, ProjectRowSkeleton } from "~/components/cards/project-row";
import CreateProjectDialog from "~/app/dashboard/teams/[id]/(users)/projects/(dialogs)/create-project";
import { PageHeader } from "~/components/ui/site-header";
import { QueryView } from "~/components/query-view";
import { WorkListEmpty } from "~/components/work-list-empty";
import { emptyReason } from "~/lib/empty-list";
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

  const query = api.teamProjects.findAll.useQuery(
    { teamId: team.team.id, completed: scope === "all" },
    { placeholderData: keepPreviousData },
  );

  // nothing open: is everything done, or was there never a project?
  const noneOpen =
    scope === "open" && !query.isPlaceholderData && query.data?.length === 0;
  const all = api.teamProjects.findAll.useQuery(
    { teamId: team.team.id, completed: true },
    { enabled: noneOpen },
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

      <QueryView
        query={query}
        errorTitle={t("team.loadError.projects")}
        loading={<ListSkeleton row={<ProjectRowSkeleton />} />}
      >
        {(data) => {
          const projects = data.filter((project) =>
            matchesQuery(filter, project.name, project.description),
          );
          if (projects.length > 0) {
            return (
              <ul className="divide-y overflow-hidden rounded-lg border">
                {projects.map((project) => (
                  <ProjectRow key={project.id} project={project} />
                ))}
              </ul>
            );
          }

          const reason = emptyReason({
            query: filter,
            scope,
            completed: {
              status: all.status,
              any: (all.data?.length ?? 0) > 0,
            },
          });
          // the rows for the new scope are still on their way
          if (query.isPlaceholderData || reason === "checking") {
            return <ListSkeleton row={<ProjectRowSkeleton />} />;
          }
          return (
            <WorkListEmpty
              kind="projects"
              reason={reason}
              icon={<IconFolder />}
              query={filter}
              onClearQuery={() => setFilter("")}
              onShowCompleted={() => setScope("all")}
              createButton={createButton}
            />
          );
        }}
      </QueryView>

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
