import { notFound } from "next/navigation";
import { api } from "~/trpc/server";
import { orNull, parseRouteId } from "~/app/dashboard/teams/[id]/team-data";
import ProcessDetail from "~/app/dashboard/teams/[id]/(users)/processes/[pid]/process-detail";

export default async function ProcessPage({
  params,
}: {
  params: Promise<{ id: string; pid: string }>;
}) {
  const { id, pid } = await params;
  const teamId = parseRouteId(id);
  const processId = parseRouteId(pid);
  if (teamId === null || processId === null) {
    notFound();
  }

  const instance = await orNull(api.instance.find({ id: processId }));
  // The process must belong to the team in the URL (team membership is
  // enforced by the team layout); otherwise any id could be read via any team.
  if (!instance || instance.teamId !== teamId) {
    notFound();
  }

  return <ProcessDetail instance={instance} />;
}
