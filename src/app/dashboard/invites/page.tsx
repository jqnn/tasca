import { PageBody, SiteHeader, SiteTitle } from "~/components/ui/site-header";
import InviteList from "~/app/dashboard/invites/invite-list";
import { getTranslations } from "next-intl/server";
import { auth } from "~/server/auth";
import { api, HydrateClient } from "~/trpc/server";

export default async function InvitesPage() {
  const [t, session] = await Promise.all([getTranslations(), auth()]);

  // The dashboard layout guarantees a session; prefetch what InviteList reads.
  if (session) {
    void api.teamInvites.findUsers.prefetch();
  }

  return (
    <>
      <SiteHeader>
        <SiteTitle title={t("common.sidebar.invites")} as="p" />
      </SiteHeader>

      <PageBody>
        <HydrateClient>
          <InviteList />
        </HydrateClient>
      </PageBody>
    </>
  );
}
