import { getTranslations } from "next-intl/server";
import { PageBody, SiteHeader, SiteTitle } from "~/components/ui/site-header";
import { auth } from "~/server/auth";
import { api, HydrateClient } from "~/trpc/server";
import { HomeOverview } from "~/app/dashboard/home/home-overview";

export default async function HomePage() {
  const [t, session] = await Promise.all([getTranslations(), auth()]);

  // The dashboard layout guarantees a session; prefetch what HomeOverview reads.
  if (session) {
    void api.home.overview.prefetch();
  }

  const name = session?.user?.displayName ?? session?.user?.userName ?? "";

  return (
    <>
      <SiteHeader>
        <SiteTitle title={t("common.sidebar.home")} as="p" />
      </SiteHeader>

      <PageBody>
        <HydrateClient>
          <HomeOverview name={name} />
        </HydrateClient>
      </PageBody>
    </>
  );
}
