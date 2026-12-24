import { useTranslations } from "next-intl";
import { PageLoading } from "~/components/page-loading";
import { PageHeader } from "~/components/ui/site-header";

import { SettingsSkeleton } from "~/app/dashboard/(admin)/settings/settings-form";

export default function SettingsLoading() {
  const t = useTranslations();
  return (
    <PageLoading title={t("common.sidebar.settings")}>
      <PageHeader
        title={t("admin.settings.title")}
        description={t("admin.settings.description")}
      />
      <SettingsSkeleton />
    </PageLoading>
  );
}
