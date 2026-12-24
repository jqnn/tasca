import { type ReactNode } from "react";
import { TeamProvider } from "~/context/TeamProvider";
import {
  PageBody,
  SiteDescription,
  SiteHeader,
  SiteTitle,
} from "~/components/ui/site-header";
import {
  TeamActionsMenu,
  TeamTabs,
} from "~/components/navigation/team-navigation";
import { notFound, redirect } from "next/navigation";
import { auth } from "~/server/auth";
import { getTranslations } from "next-intl/server";
import { getTeamAccess, parseRouteId } from "./team-data";

export default async function TeamLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{
    id: string;
  }>;
}) {
  const [t, session, { id }] = await Promise.all([
    getTranslations(),
    auth(),
    params,
  ]);
  if (!session) {
    redirect("/");
  }

  const teamId = parseRouteId(id);
  if (teamId === null) {
    notFound();
  }

  const access = await getTeamAccess(teamId);
  if (!access) {
    notFound();
  }

  const { team, role } = access;

  const title = team.personal
    ? team.createdBy
      ? (team.createdBy.displayName ?? team.createdBy.userName)
      : t("common.unknown")
    : team.name;

  const description = team.personal ? t("team.personal") : team.description;

  return (
    <TeamProvider team={team} userRole={role}>
      <SiteHeader below={<TeamTabs teamId={team.id} />}>
        <div className="flex min-w-0 flex-1 items-baseline gap-3">
          <SiteTitle title={title} as="p" className="min-w-0 basis-auto" />
          {description && (
            <SiteDescription
              description={description}
              // gives way before the title does
              className="hidden min-w-0 shrink-[999] sm:block"
            />
          )}
        </div>
        <TeamActionsMenu teamId={team.id} />
      </SiteHeader>

      <PageBody>{children}</PageBody>
    </TeamProvider>
  );
}
