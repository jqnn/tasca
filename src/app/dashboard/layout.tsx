import "~/styles/globals.css";

import { type Metadata } from "next";
import { SessionProvider } from "next-auth/react";
import { type ReactNode } from "react";
import { auth } from "~/server/auth";
import { redirect } from "next/navigation";
import { SidebarInset, SidebarProvider } from "~/components/ui/sidebar";
import { SidebarComponent } from "~/components/navigation/sidebar/sidebar";
import { api } from "~/trpc/server";

export const metadata: Metadata = {
  title: "tasca | Dashboard",
};

export default async function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/");
  }

  // Loaded on the server (with the request cookies) instead of via a client suspense query,
  // which would run during SSR without cookies. Fails if the user no longer exists.
  const role = await api.user.getRole().catch(() => null);
  if (!role) {
    redirect("/logout");
  }

  return (
    <SessionProvider session={session}>
      <SidebarProvider>
        <SidebarComponent variant="inset" role={role} />
        <SidebarInset>
          <div className="flex flex-1 flex-col">
            <div className="@container/main flex flex-1 flex-col gap-2">
              <div className="flex flex-col gap-4 p-4 md:gap-6 md:py-6">
                {children}
              </div>
            </div>
          </div>
        </SidebarInset>
      </SidebarProvider>
    </SessionProvider>
  );
}
