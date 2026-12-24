import { type Metadata } from "next";
import { SessionProvider } from "~/context/SessionProvider";
import { type ReactNode } from "react";
import { auth } from "~/server/auth";
import { redirect } from "next/navigation";
import { SidebarInset, SidebarProvider } from "~/components/ui/sidebar";
import { SidebarComponent } from "~/components/navigation/sidebar/sidebar";
import { api } from "~/trpc/server";
import { orNull } from "~/app/dashboard/teams/[id]/team-data";
import { getDemoConfig } from "~/server/demo/config";
import { getLocale } from "next-intl/server";
import { db } from "~/server/db";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default async function DashboardLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/");
  }

  // Loaded on the server (with the request cookies) instead of via a client suspense query,
  // which would run during SSR without cookies. Fails if the user no longer exists.
  const role = await orNull(api.user.getRole());
  if (!role) {
    redirect("/logout");
  }

  // e-mails to the user are written in the language they last used
  const locale = await getLocale();
  await db.user
    .updateMany({
      where: {
        id: Number(session.user.id),
        OR: [{ locale: null }, { locale: { not: locale } }],
      },
      data: { locale },
    })
    .catch(() => undefined);

  const demo = getDemoConfig();

  return (
    <SessionProvider session={session}>
      <SidebarProvider>
        <SidebarComponent
          variant="inset"
          role={role}
          demo={
            demo.enabled
              ? { resetIntervalMinutes: demo.resetIntervalMinutes }
              : null
          }
        />
        <SidebarInset className="@container/main">{children}</SidebarInset>
      </SidebarProvider>
    </SessionProvider>
  );
}
