import { notFound } from "next/navigation";
import { api } from "~/trpc/server";
import { orNull, parseRouteId } from "~/app/dashboard/teams/[id]/team-data";
import TemplateDetail from "~/app/dashboard/teams/[id]/(owner)/templates/[tid]/template-detail";

export default async function TemplatePage({
  params,
}: {
  params: Promise<{ id: string; tid: string }>;
}) {
  const { id, tid } = await params;
  const teamId = parseRouteId(id);
  const templateId = parseRouteId(tid);
  if (teamId === null || templateId === null) {
    notFound();
  }

  const template = await orNull(api.template.find({ id: templateId }));
  // The template must belong to the team in the URL (OWNER/ADMINISTRATOR role
  // is enforced by the (owner) layout); otherwise any id could be read.
  if (!template || template.teamId !== teamId) {
    notFound();
  }

  return <TemplateDetail template={template} />;
}
