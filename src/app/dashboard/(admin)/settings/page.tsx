import { getTranslations } from "next-intl/server";
import {
  PageBody,
  PageHeader,
  SiteHeader,
  SiteTitle,
} from "~/components/ui/site-header";
import { api, HydrateClient } from "~/trpc/server";
import { SettingsForm } from "~/app/dashboard/(admin)/settings/settings-form";
import { isDemoMode } from "~/server/demo/config";

// Access is restricted to ADMINISTRATORs by the (admin) layout.
export default async function SettingsPage() {
  const t = await getTranslations();

  void api.settings.get.prefetch();
  void api.settings.status.prefetch();

  return (
    <>
      <SiteHeader>
        <SiteTitle title={t("common.sidebar.settings")} as="p" />
      </SiteHeader>

      <PageBody className="pb-0 lg:pb-0">
        <PageHeader
          title={t("admin.settings.title")}
          description={t("admin.settings.description")}
        />
        <HydrateClient>
          <SettingsForm demo={isDemoMode()} />
        </HydrateClient>
      </PageBody>
    </>
  );
}
