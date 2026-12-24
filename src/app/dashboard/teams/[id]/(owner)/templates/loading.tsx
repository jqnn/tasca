import { useTranslations } from "next-intl";
import { PageHeader } from "~/components/ui/site-header";
import { Skeleton } from "~/components/ui/skeleton";
import { TableSkeleton } from "~/components/page-loading";

export default function TemplatesLoading() {
  const t = useTranslations();
  return (
    <>
      <PageHeader
        title={t("team.navigation.templates")}
        description={t("team.templates.description")}
        actions={<Skeleton className="h-9 w-36" />}
      />
      <TableSkeleton columns={4} />
    </>
  );
}
