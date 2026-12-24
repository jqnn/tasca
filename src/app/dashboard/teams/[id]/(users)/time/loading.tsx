import { useTranslations } from "next-intl";
import { PageHeader } from "~/components/ui/site-header";
import { Skeleton } from "~/components/ui/skeleton";
import { TimeReportSkeleton } from "~/app/dashboard/teams/[id]/(users)/time/time-report";

export default function TimeReportLoading() {
  const t = useTranslations();
  return (
    <>
      <PageHeader
        title={t("team.time.title")}
        description={t("team.time.description")}
        actions={<Skeleton className="h-9 w-36" />}
      />
      <TimeReportSkeleton />
    </>
  );
}
