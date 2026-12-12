import { notFound } from "next/navigation";
import { api, HydrateClient } from "~/trpc/server";
import { parseRouteId } from "~/app/dashboard/teams/[id]/team-data";
import { TeamProcessesTable } from "~/app/dashboard/teams/[id]/(users)/processes/processes-table";

export default async function TeamProcessesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const teamId = parseRouteId(id);
  if (teamId === null) {
    notFound();
  }

  // Must match the input of the first page requested by TeamProcessesTable.
  void api.instance.findAll.prefetchInfinite({
    limit: 50,
    teamId,
    completed: false,
  });

  return (
    <HydrateClient>
      <TeamProcessesTable />
    </HydrateClient>
  );
}
