import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { api, HydrateClient } from "~/trpc/server";
import { parseRouteId } from "~/app/dashboard/teams/[id]/team-data";
import { ChildrenHeader, SiteTitle } from "~/components/ui/site-header";
import { TeamProcessesTable } from "~/app/dashboard/teams/[id]/(users)/processes/processes-table";

export default async function TeamProcessesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [t, { id }] = await Promise.all([getTranslations(), params]);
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
    <>
      <ChildrenHeader>
        <SiteTitle title={t("team.navigation.processes")} />
      </ChildrenHeader>

      <HydrateClient>
        <TeamProcessesTable />
      </HydrateClient>
    </>
  );
}
