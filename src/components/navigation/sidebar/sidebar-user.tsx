"use client";

import {
  IconDeviceDesktop,
  IconKey,
  IconLogout,
  IconMoon,
  IconSelector,
  IconSun,
} from "@tabler/icons-react";
import type { Session } from "next-auth";
import { useTheme } from "next-themes";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "~/components/ui/sidebar";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { initialsOf } from "~/lib/utils";

export function SidebarUser({ session }: { session: Session | null }) {
  const { isMobile, setOpenMobile } = useSidebar();
  const { theme, setTheme } = useTheme();
  const t = useTranslations();
  if (!(session && session.user)) return;

  const userName = session.user.userName;
  const name = session.user.displayName ?? userName;

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <span
                aria-hidden="true"
                className="bg-primary text-primary-foreground grid size-8 shrink-0 place-items-center rounded-md text-xs font-semibold"
              >
                {initialsOf(name)}
              </span>
              <span className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">{name}</span>
                {userName && userName !== name && (
                  <span className="text-muted-foreground truncate text-xs">
                    {userName}
                  </span>
                )}
              </span>
              <IconSelector
                className="text-muted-foreground ml-auto size-4"
                aria-hidden="true"
              />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={8}
          >
            <DropdownMenuLabel className="text-muted-foreground text-xs font-normal">
              {t("components.userMenu.theme")}
            </DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={theme ?? "system"}
              onValueChange={setTheme}
            >
              <DropdownMenuRadioItem value="light">
                <IconSun aria-hidden="true" />
                {t("components.userMenu.light")}
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="dark">
                <IconMoon aria-hidden="true" />
                {t("components.userMenu.dark")}
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="system">
                <IconDeviceDesktop aria-hidden="true" />
                {t("components.userMenu.system")}
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link
                href={"/dashboard/api"}
                onClick={() => isMobile && setOpenMobile(false)}
              >
                <IconKey aria-hidden="true" />
                {t("api.keys.title")}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href={"/logout"}>
                <IconLogout aria-hidden="true" />
                {t("common.sidebar.logout")}
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
