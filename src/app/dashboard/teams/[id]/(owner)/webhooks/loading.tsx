import { useTranslations } from "next-intl";
import { PageHeader } from "~/components/ui/site-header";
import { Skeleton } from "~/components/ui/skeleton";
import { ListSkeleton } from "~/components/list-toolbar";
import { WebhookSkeleton } from "~/app/dashboard/teams/[id]/(owner)/webhooks/webhooks";

export default function WebhooksLoading() {
  const t = useTranslations();
  return (
    <>
      <PageHeader
        title={t("team.webhooks.title")}
        description={t("team.webhooks.description")}
        actions={<Skeleton className="h-9 w-36" />}
      />
      <ListSkeleton rows={2} row={<WebhookSkeleton />} />
    </>
  );
}
