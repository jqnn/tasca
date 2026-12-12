import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { api, HydrateClient } from "~/trpc/server";
import { parseRouteId } from "~/app/dashboard/teams/[id]/team-data";
import { ChildrenHeader, SiteTitle } from "~/components/ui/site-header";
import { TeamProjectsTable } from "~/app/dashboard/teams/[id]/(users)/projects/projects-table";

export default async function TeamProjectsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [t, { id }] = await Promise.all([getTranslations(), params]);
  const teamId = parseRouteId(id);
  if (teamId === null) {
    notFound();
  }

  // Must match the initial input used by TeamProjectsTable.
  void api.teamProjects.findAll.prefetch({ teamId, completed: false });

  return (
    <>
      <ChildrenHeader>
        <SiteTitle title={t("team.navigation.projects")} />
      </ChildrenHeader>

      <HydrateClient>
        <TeamProjectsTable />
      </HydrateClient>
    </>
  );
}
