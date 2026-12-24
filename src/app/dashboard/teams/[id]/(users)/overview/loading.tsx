"use client";

import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { PageHeader } from "~/components/ui/site-header";
import { Skeleton } from "~/components/ui/skeleton";
import { OverviewBoxes } from "~/app/dashboard/teams/[id]/(users)/overview/team-overview";

export default function TeamOverviewLoading() {
  const t = useTranslations();
  const { id } = useParams<{ id: string }>();
  return (
    <div className="flex w-full flex-col gap-8">
      <PageHeader
        title={t("team.navigation.overview")}
        description={t("team.overview.description")}
        actions={<Skeleton className="h-9 w-36" />}
        className="pb-0"
      />
      <OverviewBoxes base={`/dashboard/teams/${id}`} data={undefined} />
    </div>
  );
}
