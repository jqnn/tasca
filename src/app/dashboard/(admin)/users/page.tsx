import { SiteHeader, SiteTitle } from "~/components/ui/site-header";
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
        <SiteTitle title={t("common.sidebar.users")} />
      </SiteHeader>

      <main className="flex shrink-0 items-center gap-2 transition-[width,height] ease-linear">
        <div className={"flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6"}>
          <HydrateClient>
            <UsersTable />
          </HydrateClient>
        </div>
      </main>
    </>
  );
}
