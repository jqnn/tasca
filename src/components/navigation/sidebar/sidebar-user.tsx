"use client";

import {
  IconDeviceDesktop,
  IconBell,
  IconKey,
  IconLockPassword,
  IconLogout,
  IconMoon,
  IconPhoto,
  IconSelector,
  IconSettings,
  IconSun,
} from "@tabler/icons-react";
import type { Session } from "~/server/auth/session";
import { useTheme } from "next-themes";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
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
import * as React from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "~/components/ui/tooltip";
import { ProfileImageDialog } from "~/components/dialogs/profile-image-dialog";
import { ChangePasswordDialog } from "~/components/dialogs/change-password-dialog";
import { NotificationsDialog } from "~/components/dialogs/notifications-dialog";
import { UserAvatar } from "~/components/user-avatar";

/**
 * Whether the user has a password in tasca: directory accounts do not
 * ("none"), and demo accounts keep the one everybody uses ("locked").
 */
export type OwnPassword = "changeable" | "locked" | "none";

export function SidebarUser({
  session,
  demo = false,
  password = "none",
}: {
  session: Session | null;
  /** Demo instances have no profile pictures. */
  demo?: boolean;
  password?: OwnPassword;
}) {
  const { isMobile, setOpenMobile } = useSidebar();
  const { theme, setTheme } = useTheme();
  const t = useTranslations();
  const [imageOpen, setImageOpen] = React.useState(false);
  const [notificationsOpen, setNotificationsOpen] = React.useState(false);
  const [passwordOpen, setPasswordOpen] = React.useState(false);
  if (!session) return;

  const userName = session.user.userName;
  const name = session.user.displayName ?? userName;

  const profileImageItem = (
    <DropdownMenuItem
      disabled={demo}
      onSelect={() => {
        if (isMobile) setOpenMobile(false);
        setImageOpen(true);
      }}
    >
      <IconPhoto aria-hidden="true" />
      {t("user.profileImage.menu")}
    </DropdownMenuItem>
  );
  const passwordItem = (
    <DropdownMenuItem
      disabled={password === "locked"}
      onSelect={() => {
        if (isMobile) setOpenMobile(false);
        setPasswordOpen(true);
      }}
    >
      <IconLockPassword aria-hidden="true" />
      {t("user.password.menu")}
    </DropdownMenuItem>
  );

  /** An item that is switched off in the demo, with the reason on hover. */
  const explained = (item: React.ReactNode, reason: string) => (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="block">{item}</span>
      </TooltipTrigger>
      <TooltipContent
        side={isMobile ? "top" : "right"}
        sideOffset={4}
        className="max-w-60"
      >
        {reason}
      </TooltipContent>
    </Tooltip>
  );

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <UserAvatar name={name} image={session.user.image} />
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
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <IconSettings aria-hidden="true" />
                {t("common.sidebar.settings")}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="min-w-48 rounded-lg">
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
                {demo
                  ? explained(profileImageItem, t("demo.profileImage"))
                  : profileImageItem}
                {password === "locked"
                  ? explained(passwordItem, t("demo.password"))
                  : password === "changeable" && passwordItem}
                <DropdownMenuItem asChild>
                  <Link
                    href={"/dashboard/api"}
                    onClick={() => isMobile && setOpenMobile(false)}
                  >
                    <IconKey aria-hidden="true" />
                    {t("api.keys.title")}
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    if (isMobile) setOpenMobile(false);
                    setNotificationsOpen(true);
                  }}
                >
                  <IconBell aria-hidden="true" />
                  {t("user.notifications.menu")}
                </DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href={"/logout"}>
                <IconLogout aria-hidden="true" />
                {t("common.sidebar.logout")}
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {notificationsOpen && (
          <NotificationsDialog
            open={notificationsOpen}
            setOpen={setNotificationsOpen}
          />
        )}
        {passwordOpen && (
          <ChangePasswordDialog
            userName={userName}
            open={passwordOpen}
            setOpen={setPasswordOpen}
          />
        )}
        {!demo && (
          <ProfileImageDialog
            open={imageOpen}
            setOpen={setImageOpen}
            name={name}
            image={session.user.image}
          />
        )}
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
