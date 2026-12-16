"use client";

import * as React from "react";
import {
  IconFolders,
  IconHome,
  IconLayoutDashboard,
  IconLock,
  IconMailOpened,
  IconSettings,
  IconUsers,
} from "@tabler/icons-react";

import { SidebarItems } from "~/components/navigation/sidebar/sidebar-items";
import { SidebarUser } from "~/components/navigation/sidebar/sidebar-user";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "~/components/ui/sidebar";
import { useSession } from "~/context/SessionProvider";
import type { Role } from "@prisma/client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { BrandLogo } from "~/components/brand/brand-mark";
import { SidebarDemoNotice } from "~/components/navigation/sidebar/sidebar-demo-notice";
import { GlobalSearch } from "~/components/navigation/global-search";

const data = {
  navMain: [
    {
      title: "common.sidebar.home",
      url: "/dashboard/home",
      icon: IconHome,
    },
    {
      title: "common.sidebar.teams",
      url: "/dashboard/teams",
      icon: IconFolders,
    },
    {
      title: "common.sidebar.invites",
      url: "/dashboard/invites",
      icon: IconMailOpened,
    },
  ],
  navAdmin: [
    {
      title: "common.sidebar.overview",
      url: "/dashboard/overview",
      icon: IconLayoutDashboard,
    },
    {
      title: "common.sidebar.users",
      url: "/dashboard/users",
      icon: IconUsers,
    },
    {
      title: "common.sidebar.authMethods",
      url: "/dashboard/authentication",
      icon: IconLock,
    },
    {
      title: "common.sidebar.settings",
      url: "/dashboard/settings",
      icon: IconSettings,
    },
  ],
} as const;

export function SidebarComponent({
  role,
  demo,
  ...props
}: React.ComponentProps<typeof Sidebar> & {
  role: Role;
  /** Set on demo instances. */
  demo?: { resetIntervalMinutes: number } | null;
}) {
  const t = useTranslations();
  const { data: session } = useSession();
  // The dashboard layout only renders for signed-in users.
  if (!session) return null;

  const isAdmin = role == "ADMINISTRATOR";

  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              size="lg"
              className="hover:bg-transparent active:bg-transparent"
            >
              <Link
                href="/dashboard/home"
                aria-label={t("components.navigation.home")}
              >
                <BrandLogo markClassName="size-7" />
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <GlobalSearch />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarItems items={data.navMain} />
        {isAdmin && (
          <SidebarItems title={"common.sidebar.admin"} items={data.navAdmin} />
        )}
      </SidebarContent>
      <SidebarFooter>
        {demo && (
          <SidebarDemoNotice resetIntervalMinutes={demo.resetIntervalMinutes} />
        )}
        <SidebarUser session={session} demo={!!demo} />
      </SidebarFooter>
    </Sidebar>
  );
}
