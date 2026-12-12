import { PageBody, SiteHeader, SiteTitle } from "~/components/ui/site-header";
import UsersTable from "~/app/dashboard/(admin)/users/table";
import { getTranslations } from "next-intl/server";
import { api, HydrateClient } from "~/trpc/server";

// Access is restricted to ADMINISTRATORs by the (admin) layout.
export default async function UsersPage() {
  const t = await getTranslations();

  void api.user.findAll.prefetch();

  return (
    <>
      <SiteHeader>
        <SiteTitle title={t("common.sidebar.users")} as="p" />
      </SiteHeader>

      <PageBody>
        <HydrateClient>
          <UsersTable />
        </HydrateClient>
      </PageBody>
    </>
  );
}
