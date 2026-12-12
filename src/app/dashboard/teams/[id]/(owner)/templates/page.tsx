import { notFound } from "next/navigation";
import { api, HydrateClient } from "~/trpc/server";
import { parseRouteId } from "~/app/dashboard/teams/[id]/team-data";
import TeamTemplatesTable from "~/app/dashboard/teams/[id]/(owner)/templates/templates-table";

export default async function TeamTemplatesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const teamId = parseRouteId(id);
  if (teamId === null) {
    notFound();
  }

  void api.template.findAll.prefetch({ teamId });

  return (
    <HydrateClient>
      <TeamTemplatesTable />
    </HydrateClient>
  );
}
