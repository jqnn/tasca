import { notFound } from "next/navigation";
import { api, HydrateClient } from "~/trpc/server";
import { parseRouteId } from "~/app/dashboard/teams/[id]/team-data";
import { TeamProcessesTable } from "~/app/dashboard/teams/[id]/(users)/processes/processes-table";
import { parseProcessFilters, processListInput } from "~/lib/process-list";

export default async function TeamProcessesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const teamId = parseRouteId(id);
  if (teamId === null) {
    notFound();
  }

  // Must match the input of the first page requested by TeamProcessesTable.
  const filters = parseProcessFilters({
    get: (name) => {
      const value = query[name];
      return (Array.isArray(value) ? value[0] : value) ?? null;
    },
  });
  void api.instance.findAll.prefetchInfinite(processListInput(teamId, filters));

  return (
    <HydrateClient>
      <TeamProcessesTable />
    </HydrateClient>
  );
}
