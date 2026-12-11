import { type ReactNode } from "react";
import { TeamProvider } from "~/context/TeamProvider";
import {
  SiteDescription,
  SiteHeader,
  SiteTitle,
} from "~/components/ui/site-header";
import { TeamNavigationComponent } from "~/components/navigation/team-navigation";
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
      <SiteHeader>
        <SiteTitle title={title} />
        {description && <SiteDescription description={description} />}
        <TeamNavigationComponent teamId={team.id} />
      </SiteHeader>

      <main className="flex shrink-0 items-center gap-2 transition-[width,height] ease-linear">
        <div className="flex w-full flex-col items-center gap-1 px-4 lg:gap-2 lg:px-6">
          {children}
        </div>
      </main>
    </TeamProvider>
  );
}
