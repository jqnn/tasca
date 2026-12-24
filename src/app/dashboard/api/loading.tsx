import { useTranslations } from "next-intl";
import { PageLoading } from "~/components/page-loading";
import { PageHeader } from "~/components/ui/site-header";
import { Skeleton } from "~/components/ui/skeleton";
import { ListSkeleton } from "~/components/list-toolbar";
import { ApiKeySkeleton } from "~/app/dashboard/api/api-key-list";

export default function ApiKeysLoading() {
  const t = useTranslations();
  return (
    <PageLoading title={t("api.keys.title")}>
      <PageHeader
        title={t("api.keys.title")}
        description={t("api.keys.description")}
        actions={<Skeleton className="h-9 w-36" />}
      />
      <ListSkeleton rows={2} row={<ApiKeySkeleton />} />
    </PageLoading>
  );
}
