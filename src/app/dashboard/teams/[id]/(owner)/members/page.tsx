import { notFound } from "next/navigation";
import { api, HydrateClient } from "~/trpc/server";
import { parseRouteId } from "~/app/dashboard/teams/[id]/team-data";
import TeamMembersView from "~/app/dashboard/teams/[id]/(owner)/members/members-view";

export default async function TeamMembersPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const teamId = parseRouteId((await params).id);
  if (teamId === null) {
    notFound();
  }

  void api.teamMember.findAll.prefetch({ id: teamId });
  void api.teamInvites.findTeams.prefetch({ id: teamId });

  return (
    <HydrateClient>
      <TeamMembersView />
    </HydrateClient>
  );
}
