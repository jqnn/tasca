import type { ReactNode } from "react";
import * as React from "react";
import Link from "next/link";
import { IconChevronLeft } from "@tabler/icons-react";
import { cn } from "~/lib/utils";
import { SidebarTrigger } from "~/components/ui/sidebar";
import { Separator } from "~/components/ui/separator";

/** Top bar of a dashboard page: sidebar toggle plus page context. */
export function SiteHeader({
  children,
  below,
}: Readonly<{ children: ReactNode; below?: ReactNode }>) {
  return (
    <header className="bg-background/90 supports-[backdrop-filter]:bg-background/75 sticky top-0 z-20 shrink-0 border-b backdrop-blur md:rounded-t-xl">
      <div className="flex h-14 w-full items-center gap-2 px-4 lg:px-6">
        <SidebarTrigger className="-ml-1.5" />
        <Separator
          orientation="vertical"
          className="mr-1 data-[orientation=vertical]:h-5"
        />
        {children}
      </div>
      {below}
    </header>
  );
}

/** Title shown in the top bar. Rendered as the page heading unless `as` says otherwise. */
export function SiteTitle({
  title,
  as: Component = "h1",
  className,
}: {
  title: string;
  as?: "h1" | "p" | "span";
  className?: string;
}) {
  return (
    <Component
      className={cn(
        "font-display truncate text-base font-semibold tracking-tight",
        className,
      )}
    >
      {title}
    </Component>
  );
}

export function SiteDescription({
  description,
  className,
}: {
  description: string;
  className?: string;
}) {
  return (
    <p className={cn("text-muted-foreground truncate text-sm", className)}>
      {description}
    </p>
  );
}

/** Content area below the top bar, with consistent gutters and max width. */
export function PageBody({
  children,
  className,
}: Readonly<{ children: ReactNode; className?: string }>) {
  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-6 lg:px-8 lg:py-8",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Heading block of a page: optional back link, title, description, actions. */
export function PageHeader({
  title,
  description,
  actions,
  back,
  children,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex w-full flex-col pb-6", className)}>
      {back && (
        <Link
          href={back.href}
          className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 mb-3 -ml-1 inline-flex w-fit items-center gap-0.5 rounded-sm pr-1 text-sm transition-colors outline-none focus-visible:ring-[3px]"
        >
          <IconChevronLeft className="size-4" aria-hidden="true" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-64">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-balance wrap-anywhere">
            {title}
          </h1>
          {description && (
            <div className="text-muted-foreground mt-1.5 max-w-prose text-sm text-pretty">
              {description}
            </div>
          )}
        </div>
        {actions && (
          <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">
            {actions}
          </div>
        )}
      </div>
      {children}
    </div>
  );
}
