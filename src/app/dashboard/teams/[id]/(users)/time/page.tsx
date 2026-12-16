import { notFound } from "next/navigation";
import { api, HydrateClient } from "~/trpc/server";
import { parseRouteId } from "~/app/dashboard/teams/[id]/team-data";
import TimeReport from "~/app/dashboard/teams/[id]/(users)/time/time-report";

export default async function TeamTimePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const teamId = parseRouteId((await params).id);
  if (teamId === null) {
    notFound();
  }

  void api.timeReport.filters.prefetch({ teamId });

  return (
    <HydrateClient>
      <TimeReport teamId={teamId} />
    </HydrateClient>
  );
}
