import { notFound } from "next/navigation";
import { api, HydrateClient } from "~/trpc/server";
import { parseRouteId } from "~/app/dashboard/teams/[id]/team-data";
import TeamWebhooks from "~/app/dashboard/teams/[id]/(owner)/webhooks/webhooks";

export default async function TeamWebhooksPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const teamId = parseRouteId((await params).id);
  if (teamId === null) {
    notFound();
  }

  void api.webhook.findAll.prefetch({ id: teamId });

  return (
    <HydrateClient>
      <TeamWebhooks teamId={teamId} />
    </HydrateClient>
  );
}
