import { notFound } from "next/navigation";
import { api, HydrateClient } from "~/trpc/server";
import { parseRouteId } from "~/app/dashboard/teams/[id]/team-data";
import { TeamProjectsTable } from "~/app/dashboard/teams/[id]/(users)/projects/projects-table";

export default async function TeamProjectsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const teamId = parseRouteId(id);
  if (teamId === null) {
    notFound();
  }

  // Must match the initial input used by TeamProjectsTable.
  void api.teamProjects.findAll.prefetch({ teamId, completed: false });

  return (
    <HydrateClient>
      <TeamProjectsTable />
    </HydrateClient>
  );
}
