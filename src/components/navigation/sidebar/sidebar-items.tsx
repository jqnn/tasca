"use client";

import { IconAlertTriangle, type Icon } from "@tabler/icons-react";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "~/components/ui/sidebar";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import type { MessageKey } from "~/lib/i18n";

export function SidebarItems({
  items,
  title = null,
  warnings,
}: {
  items: readonly {
    title: MessageKey;
    url: string;
    icon?: Icon;
  }[];
  title?: MessageKey | null;
  /** Problems to look at, by the `url` of the item that shows them. */
  warnings?: Partial<Record<string, string>>;
}) {
  const t = useTranslations();
  const pathname = usePathname();
  const { isMobile, setOpenMobile } = useSidebar();

  return (
    <SidebarGroup>
      {title && <SidebarGroupLabel>{t(title)}</SidebarGroupLabel>}

      <SidebarGroupContent>
        <SidebarMenu>
          {items.map((item) => {
            const active =
              pathname === item.url || pathname.startsWith(`${item.url}/`);
            const warning = warnings?.[item.url];
            return (
              <SidebarMenuItem key={item.title}>
                <SidebarMenuButton
                  asChild
                  isActive={active}
                  tooltip={t(item.title)}
                >
                  <Link
                    href={item.url}
                    aria-current={active ? "page" : undefined}
                    onClick={() => isMobile && setOpenMobile(false)}
                  >
                    {item.icon && <item.icon aria-hidden="true" />}
                    <span>{t(item.title)}</span>
                    {warning && (
                      <span
                        title={warning}
                        className="text-destructive ml-auto shrink-0"
                      >
                        <IconAlertTriangle
                          aria-hidden="true"
                          className="size-4"
                        />
                        <span className="sr-only">{warning}</span>
                      </span>
                    )}
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
