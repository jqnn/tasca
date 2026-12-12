import { type ReactNode } from "react";
import { notFound } from "next/navigation";
import { getTeamAccess, parseRouteId } from "../../team-data";

/** Server-side guard: managing members is restricted to team OWNERs. */
export default async function TeamMembersLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const teamId = parseRouteId(id);
  if (teamId === null) {
    notFound();
  }

  const access = await getTeamAccess(teamId);
  if (access?.role !== "OWNER") {
    notFound();
  }

  return <>{children}</>;
}
