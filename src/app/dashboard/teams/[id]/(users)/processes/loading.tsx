import { useTranslations } from "next-intl";
import { PageHeader } from "~/components/ui/site-header";
import { Skeleton } from "~/components/ui/skeleton";
import { ListSkeleton } from "~/components/list-toolbar";
import { ProcessRowSkeleton } from "~/components/cards/process-row";

export default function ProcessesLoading() {
  const t = useTranslations();
  return (
    <>
      <PageHeader
        title={t("team.navigation.processes")}
        description={t("team.processes.description")}
        actions={<Skeleton className="h-9 w-36" />}
      />
      <Skeleton className="mb-4 h-9 w-full sm:max-w-xs" />
      <ListSkeleton row={<ProcessRowSkeleton />} />
    </>
  );
}
