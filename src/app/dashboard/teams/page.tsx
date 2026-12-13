import { SiteHeader, SiteTitle, PageBody } from "~/components/ui/site-header";
import { TeamList } from "~/app/dashboard/teams/team-list";
import { getTranslations } from "next-intl/server";
import { auth } from "~/server/auth";
import { api, HydrateClient } from "~/trpc/server";

export default async function TeamsPage() {
  const [t, session] = await Promise.all([getTranslations(), auth()]);

  // The dashboard layout guarantees a session; prefetch what TeamList reads.
  if (session) {
    void api.team.canCreate.prefetch();
    void api.team.findAll.prefetch();
  }

  return (
    <>
      <SiteHeader>
        <SiteTitle title={t("common.sidebar.teams")} as="p" />
      </SiteHeader>

      <PageBody>
        <HydrateClient>
          <TeamList />
        </HydrateClient>
      </PageBody>
    </>
  );
}
