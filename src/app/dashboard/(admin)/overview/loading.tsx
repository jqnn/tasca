import { useTranslations } from "next-intl";
import { PageLoading } from "~/components/page-loading";
import { PageHeader } from "~/components/ui/site-header";

import { StatsBoxes } from "~/app/dashboard/(admin)/overview/stats";

export default function OverviewLoading() {
  const t = useTranslations();
  return (
    <PageLoading title={t("common.sidebar.overview")} className="gap-10">
      <PageHeader
        title={t("admin.dashboard.title")}
        description={t("admin.dashboard.description")}
        className="pb-0"
      />
      <StatsBoxes stats={undefined} />
    </PageLoading>
  );
}
