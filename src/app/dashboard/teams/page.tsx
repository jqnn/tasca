import { SiteHeader, SiteTitle } from "~/components/ui/site-header";
import { TeamList } from "~/app/dashboard/teams/team-list";
import { getTranslations } from "next-intl/server";
import { auth } from "~/server/auth";
import { api, HydrateClient } from "~/trpc/server";

export default async function TeamsPage() {
  const [t, session] = await Promise.all([getTranslations(), auth()]);

  // The dashboard layout guarantees a session; prefetch what TeamList reads.
  if (session) {
    void api.user.getRole.prefetch({ id: Number(session.user.id) });
    void api.team.findAll.prefetch({ id: session.user.id });
  }

  return (
    <>
      <SiteHeader>
        <SiteTitle title={t("common.sidebar.teams")} />
      </SiteHeader>

      <main className="flex shrink-0 items-center gap-2 transition-[width,height] ease-linear">
        <div className={"flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6"}>
          <div className={"w-full"}>
            <HydrateClient>
              <TeamList />
            </HydrateClient>
          </div>
        </div>
      </main>
    </>
  );
}
