import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { parseProjectView, PROJECT_VIEW_COOKIE } from "~/lib/project-view";
import { api, HydrateClient } from "~/trpc/server";
import { orNull, parseRouteId } from "~/app/dashboard/teams/[id]/team-data";
import ProjectDetail from "~/app/dashboard/teams/[id]/(users)/projects/[pid]/project-detail";

export default async function ProjectPage({
  params,
}: {
  params: Promise<{ id: string; pid: string }>;
}) {
  const { id, pid } = await params;
  const teamId = parseRouteId(id);
  const projectId = parseRouteId(pid);
  if (teamId === null || projectId === null) {
    notFound();
  }

  const project = await orNull(api.teamProjects.find({ id: projectId }));
  // The project must belong to the team in the URL (team membership is
  // enforced by the team layout); otherwise any id could be read via any team.
  if (!project || project.teamId !== teamId) {
    notFound();
  }

  const view = parseProjectView(
    (await cookies()).get(PROJECT_VIEW_COOKIE)?.value,
  );

  // Used by ProjectTasksTable for the editor selection.
  void api.teamMember.findAll.prefetch({ id: teamId });

  return (
    <HydrateClient>
      <ProjectDetail project={project} initialView={view} />
    </HydrateClient>
  );
}
