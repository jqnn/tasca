import { SiteHeader, SiteTitle } from "~/components/ui/site-header";
import AuthenticationMethodsTable from "~/app/dashboard/(admin)/authentication/table";
import { getTranslations } from "next-intl/server";
import { api, HydrateClient } from "~/trpc/server";

// Access is restricted to ADMINISTRATORs by the (admin) layout.
export default async function AuthenticationMethodsPage() {
  const t = await getTranslations();

  void api.authMethod.findAll.prefetch();

  return (
    <>
      <SiteHeader>
        <SiteTitle title={t("common.sidebar.authMethods")} />
      </SiteHeader>

      <main className="flex shrink-0 items-center gap-2 transition-[width,height] ease-linear">
        <div className={"flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6"}>
          <HydrateClient>
            <AuthenticationMethodsTable />
          </HydrateClient>
        </div>
      </main>
    </>
  );
}
