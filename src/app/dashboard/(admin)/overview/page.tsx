import { getTranslations } from "next-intl/server";
import {
  PageBody,
  PageHeader,
  SiteHeader,
  SiteTitle,
} from "~/components/ui/site-header";
import { api, HydrateClient } from "~/trpc/server";
import { AdminStats } from "~/app/dashboard/(admin)/overview/stats";
import { TeamsOverview } from "~/app/dashboard/(admin)/overview/teams-overview";
import {
  AUDIT_PAGE_SIZE,
  AuditLog,
} from "~/app/dashboard/(admin)/overview/audit-log";

// Access is restricted to ADMINISTRATORs by the (admin) layout.
export default async function OverviewPage() {
  const t = await getTranslations();

  // Inputs must match the first requests of the client components.
  void api.admin.stats.prefetch();
  void api.admin.teams.prefetch({ includePersonal: false });
  void api.admin.auditLog.prefetchInfinite({ limit: AUDIT_PAGE_SIZE });

  return (
    <>
      <SiteHeader>
        <SiteTitle title={t("common.sidebar.overview")} as="p" />
      </SiteHeader>

      <PageBody className="gap-10">
        <PageHeader
          className="pb-0"
          title={t("admin.dashboard.title")}
          description={t("admin.dashboard.description")}
        />
        <HydrateClient>
          <AdminStats />
          <TeamsOverview />
          <AuditLog />
        </HydrateClient>
      </PageBody>
    </>
  );
}
