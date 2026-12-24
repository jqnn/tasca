import { useTranslations } from "next-intl";
import { PageHeader } from "~/components/ui/site-header";

import { TableSkeleton } from "~/components/page-loading";
import { Skeleton } from "~/components/ui/skeleton";

export default function MembersLoading() {
  const t = useTranslations();
  return (
    <>
      <PageHeader
        title={t("team.navigation.members")}
        description={t("team.members.description")}
      />
      <Skeleton className="mb-4 h-9 w-48" />
      <TableSkeleton columns={4} />
    </>
  );
}
