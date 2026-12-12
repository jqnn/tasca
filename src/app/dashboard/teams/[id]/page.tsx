import { redirect } from "next/navigation";

/** A team opens on its overview. */
export default async function TeamPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/dashboard/teams/${encodeURIComponent(id)}/overview`);
}
