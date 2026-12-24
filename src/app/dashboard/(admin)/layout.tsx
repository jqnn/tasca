import { type ReactNode } from "react";
import { auth } from "~/server/auth";
import { redirect } from "next/navigation";
import { api } from "~/trpc/server";
import { orNull } from "~/app/dashboard/teams/[id]/team-data";

export default async function AdminLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/");
  }

  const role = await orNull(api.user.getRole());
  if (role != "ADMINISTRATOR") {
    redirect("/");
  }

  return <>{children}</>;
}
