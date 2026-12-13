"use client";

import { useRouter } from "next/navigation";
import React from "react";
import { useTranslations } from "next-intl";
import { IconCircleCheck, IconCircleDashed } from "@tabler/icons-react";
import { api, type RouterOutputs } from "~/trpc/react";
import ProjectTasksTable from "~/app/dashboard/teams/[id]/(users)/projects/[pid]/project-tasks";
import { Button } from "~/components/ui/button";
import { cn, isProjectDone, showErrorToast, showToast } from "~/lib/utils";
import { type ProjectView, storeProjectView } from "~/lib/project-view";
import { PageHeader } from "~/components/ui/site-header";
import { StatusBadge } from "~/components/ui/status-badge";
import { TickStrip } from "~/components/ui/tick-strip";
import { CompletionBar } from "~/components/instance/detail";

type Project = NonNullable<RouterOutputs["teamProjects"]["find"]>;

export default function ProjectDetail({
  project: initialProject,
  initialView,
}: {
  project: Project;
  /** The view remembered in the cookie, read on the server. */
  initialView: ProjectView;
}) {
  const [view, setView] = React.useState(initialView);
  // server-rendered data seeds the query cache so invalidations refresh it
  const { data } = api.teamProjects.find.useQuery(
    { id: initialProject.id },
    { initialData: initialProject },
  );
  const project = data ?? initialProject;
  const t = useTranslations();
  const router = useRouter();

  const updateMutation = api.teamProjects.updateProjectState.useMutation();

  const total = project.ProjectTask.length;
  const done = project.ProjectTask.filter(
    (task) => task.status === "COMPLETED",
  ).length;
  const ready = isProjectDone(project.ProjectTask);

  const handleDone = () => {
    if (!ready) {
      showToast(t("common.error"), t("team.mark-as-done.project.not-done"));
      return;
    }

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
    <div
      className={cn(
        "mx-auto w-full",
        // the board needs room for its columns
        view === "board" ? "max-w-7xl" : "max-w-3xl",
      )}
    >
      <PageHeader
        back={{
          href: `/dashboard/teams/${project.teamId}/projects`,
          label: t("team.navigation.projects"),
        }}
        title={project.name}
        description={project.description}
        actions={<StatusBadge status={project.status} />}
      >
        {total > 0 && (
          <div className="mt-6 flex items-center gap-4">
            <TickStrip
              size="lg"
              done={done}
              total={total}
              label={t("components.progress.tasks", { done, total })}
              className="flex-1"
            />
            <span
              aria-hidden="true"
              className="font-display text-sm font-semibold whitespace-nowrap tabular-nums"
            >
              {done} / {total}
            </span>
          </div>
        )}
      </PageHeader>

      <ProjectTasksTable
        project={project}
        view={view}
        onViewChange={(next) => {
          setView(next);
          storeProjectView(next);
        }}
      />

      {project.status === "OPEN" && total > 0 && (
        <CompletionBar
          icon={
            ready ? (
              <IconCircleCheck className="text-primary" />
            ) : (
              <IconCircleDashed className="text-signal" />
            )
          }
          message={
            ready
              ? t("team.project.ready")
              : t("team.process.remainingTasks", { count: total - done })
          }
          action={
            <Button
              onClick={handleDone}
              disabled={updateMutation.isPending}
              variant={ready ? "default" : "outline"}
            >
              {t("team.project.complete")}
            </Button>
          }
        />
      )}
    </div>
  );
}
