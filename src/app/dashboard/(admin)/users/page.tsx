import { PageBody, SiteHeader, SiteTitle } from "~/components/ui/site-header";
import UsersTable from "~/app/dashboard/(admin)/users/table";
import { getTranslations } from "next-intl/server";
import { api, HydrateClient } from "~/trpc/server";
import { auth } from "~/server/auth";
import {
  DEMO_ADMIN_USER_NAME,
  isDemoMode,
  PROTECTED_DEMO_USER_NAMES,
} from "~/server/demo/config";

// Access is restricted to ADMINISTRATORs by the (admin) layout.
export default async function UsersPage() {
  const t = await getTranslations();
  const session = await auth();

  void api.user.findAll.prefetch();
  void api.settings.get.prefetch();

  return (
    <>
      <SiteHeader>
        <SiteTitle title={t("common.sidebar.users")} as="p" />
      </SiteHeader>

      <PageBody>
        <HydrateClient>
          <UsersTable
            currentUserId={Number(session?.user.id)}
            protectedUserNames={
              isDemoMode()
                ? [...PROTECTED_DEMO_USER_NAMES]
                : [DEMO_ADMIN_USER_NAME]
            }
            // same rule as `assertNotProtectedDemoUser` on the server
            emailLockedUserNames={
              isDemoMode() ? [...PROTECTED_DEMO_USER_NAMES] : []
            }
          />
        </HydrateClient>
      </PageBody>
    </>
  );
}
