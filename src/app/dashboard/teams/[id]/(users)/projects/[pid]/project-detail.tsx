"use client";

import { useRouter } from "next/navigation";
import React from "react";
import { api, type RouterOutputs } from "~/trpc/react";
import {
  ChildrenHeader,
  SiteDescription,
  SiteTitle,
} from "~/components/ui/site-header";
import ProjectTasksTable from "~/app/dashboard/teams/[id]/(users)/projects/[pid]/project-tasks";
import { Button } from "~/components/ui/button";
import { isProjectDone, showErrorToast, showToast } from "~/lib/utils";
import { useTranslations } from "next-intl";

type Project = NonNullable<RouterOutputs["teamProjects"]["find"]>;

export default function ProjectDetail({
  project: initialProject,
}: {
  project: Project;
}) {
  // server-rendered data seeds the query cache so invalidations refresh it
  const { data } = api.teamProjects.find.useQuery(
    { id: initialProject.id },
    { initialData: initialProject },
  );
  const project = data ?? initialProject;
  const t = useTranslations();
  const router = useRouter();

  const updateMutation = api.teamProjects.updateProjectState.useMutation();

  const handleDone = () => {
    if (!isProjectDone(project.ProjectTask)) {
      showToast(t("common.error"), t("team.project.mark-as-done.not-done"));
      return;
    }

    showToast(
      t("team.mark-as-done.project.loading.title"),
      t("team.mark-as-done.project.loading.message"),
    );
    updateMutation.mutate(
      { id: project.id, value: "COMPLETED" },
      {
        onSuccess: () => {
          showToast(
            t("team.mark-as-done.project.success.title"),
            t("team.mark-as-done.project.success.message"),
          );
          router.push(`/dashboard/teams/${project.teamId}/projects`);
        },
        onError: () => {
          showErrorToast(t);
        },
      },
    );
  };

  return (
    <div className={"w-full"}>
      <ChildrenHeader>
        <SiteTitle title={`${t("team.common.project")} - ${project.name}`} />
        {project.description && (
          <SiteDescription description={project.description} />
        )}
      </ChildrenHeader>

      <ProjectTasksTable project={project} tasks={project.ProjectTask} />

      {project.status == "OPEN" && (
        <div className={"mt-4"}>
          <Button variant={"default"} onClick={handleDone}>
            {t("team.common.mark-as-done")}
          </Button>
        </div>
      )}
    </div>
  );
}
