import { useTranslations } from "next-intl";
import { PageLoading, TitleSkeleton } from "~/components/page-loading";
import { PageHeader } from "~/components/ui/site-header";

import { HomeBoxes } from "~/app/dashboard/home/home-overview";

export default function HomeLoading() {
  const t = useTranslations();
  return (
    <PageLoading title={t("common.sidebar.home")} className="gap-8">
      <PageHeader
        title={<TitleSkeleton />}
        description={t("home.description")}
        className="pb-0"
      />
      <HomeBoxes data={undefined} />
    </PageLoading>
  );
}
