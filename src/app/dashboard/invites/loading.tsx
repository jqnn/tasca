import { useTranslations } from "next-intl";
import { PageLoading } from "~/components/page-loading";
import { PageHeader } from "~/components/ui/site-header";

import { ListSkeleton } from "~/components/list-toolbar";
import { InviteSkeleton } from "~/app/dashboard/invites/invite-list";

export default function InvitesLoading() {
  const t = useTranslations();
  return (
    <PageLoading title={t("common.sidebar.invites")}>
      <PageHeader
        title={t("common.sidebar.invites")}
        description={t("user.invite.description")}
      />
      <ListSkeleton rows={2} row={<InviteSkeleton />} />
    </PageLoading>
  );
}
