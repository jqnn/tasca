import { useTranslations } from "next-intl";
import { PageLoading, TableSkeleton } from "~/components/page-loading";
import { PageHeader } from "~/components/ui/site-header";
import { Skeleton } from "~/components/ui/skeleton";

export default function UsersLoading() {
  const t = useTranslations();
  return (
    <PageLoading title={t("common.sidebar.users")}>
      <PageHeader
        title={t("common.sidebar.users")}
        actions={<Skeleton className="h-9 w-36" />}
      />
      <TableSkeleton columns={5} />
    </PageLoading>
  );
}
