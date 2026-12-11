import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { api, HydrateClient } from "~/trpc/server";
import { parseRouteId } from "~/app/dashboard/teams/[id]/team-data";
import { ChildrenHeader, SiteTitle } from "~/components/ui/site-header";
import TeamTemplatesTable from "~/app/dashboard/teams/[id]/(owner)/templates/templates-table";

export default async function TeamTemplatesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [t, { id }] = await Promise.all([getTranslations(), params]);
  const teamId = parseRouteId(id);
  if (teamId === null) {
    notFound();
  }

  void api.template.findAll.prefetch({ teamId });

  return (
    <>
      <ChildrenHeader>
        <SiteTitle title={t("team.navigation.templates")} />
      </ChildrenHeader>

      <HydrateClient>
        <TeamTemplatesTable />
      </HydrateClient>
    </>
  );
}
