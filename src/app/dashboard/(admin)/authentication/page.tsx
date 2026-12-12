import { PageBody, SiteHeader, SiteTitle } from "~/components/ui/site-header";
import AuthenticationMethodsTable from "~/app/dashboard/(admin)/authentication/table";
import { getTranslations } from "next-intl/server";
import { api, HydrateClient } from "~/trpc/server";
import { isDemoMode } from "~/server/demo/config";

// Access is restricted to ADMINISTRATORs by the (admin) layout.
export default async function AuthenticationMethodsPage() {
  const t = await getTranslations();

  void api.authMethod.findAll.prefetch();

  return (
    <>
      <SiteHeader>
        <SiteTitle title={t("common.sidebar.authMethods")} as="p" />
      </SiteHeader>

      <PageBody>
        <HydrateClient>
          <AuthenticationMethodsTable demo={isDemoMode()} />
        </HydrateClient>
      </PageBody>
    </>
  );
}
