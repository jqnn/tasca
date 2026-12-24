import { useTranslations } from "next-intl";
import { PageLoading } from "~/components/page-loading";
import { PageHeader } from "~/components/ui/site-header";

import { TeamGridSkeleton } from "~/app/dashboard/teams/team-list";

export default function TeamsLoading() {
  const t = useTranslations();
  return (
    <PageLoading title={t("common.sidebar.teams")}>
      <PageHeader
        title={t("common.sidebar.teams")}
        description={t("team.list.description")}
      />
      <TeamGridSkeleton />
    </PageLoading>
  );
}
