import { notFound } from "next/navigation";
import { api, HydrateClient } from "~/trpc/server";
import { parseRouteId } from "~/app/dashboard/teams/[id]/team-data";
import { TeamOverview } from "~/app/dashboard/teams/[id]/(users)/overview/team-overview";

export default async function TeamOverviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const teamId = parseRouteId(id);
  if (teamId === null) {
    notFound();
  }

  // Must match the input used by TeamOverview.
  void api.team.overview.prefetch({ id: teamId });

  return (
    <HydrateClient>
      <TeamOverview />
    </HydrateClient>
  );
}
