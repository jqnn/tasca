import { type ReactNode } from "react";
import { notFound } from "next/navigation";
import { getTeamAccess, parseRouteId } from "../team-data";

/**
 * Server-side guard for team management pages (templates, members):
 * only team OWNERs and ADMINISTRATORs may access them.
 */
export default async function TeamOwnerLayout({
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
  if (access?.role !== "OWNER" && access?.role !== "ADMINISTRATOR") {
    notFound();
  }

  return <>{children}</>;
}
