"use client";

import type * as React from "react";
import Link from "next/link";
import { useFormatter } from "next-intl";
import { IconAlertTriangle, IconArrowRight } from "@tabler/icons-react";
import { Skeleton } from "~/components/ui/skeleton";
import { formatCount } from "~/lib/format-count";
import { cn } from "~/lib/utils";

/** A key figure with a short hint below; a link when `href` is set. */
export function StatTile({
  href,
  icon,
  label,
  value,
  hint,
  warning = false,
}: {
  href?: string;
  icon: React.ReactNode;
  label: string;
  /** `undefined` while loading: the label is already known. */
  value: number | undefined;
  hint: string | undefined;
  warning?: boolean;
}) {
  const format = useFormatter();
  const className =
    "group bg-card flex flex-col gap-3 rounded-xl border p-4 transition-colors outline-none sm:p-5";
  const content = (
    <>
      <span className="text-muted-foreground flex items-center gap-2 text-sm [&_svg]:size-4">
        <span aria-hidden="true">{icon}</span>
        <span className="min-w-0 hyphens-auto">{label}</span>
      </span>
      <span
        className="font-display text-3xl leading-none font-semibold tabular-nums"
        title={
          value !== undefined && value >= 1000
            ? format.number(value)
            : undefined
        }
      >
        {value === undefined ? (
          <Skeleton className="h-[1em] w-12" />
        ) : (
          formatCount(format, value)
        )}
      </span>
      <span
        className={cn(
          "flex items-start gap-1 text-xs",
          warning ? "text-signal-foreground" : "text-muted-foreground",
        )}
      >
        {warning && (
          <IconAlertTriangle
            aria-hidden="true"
            className="mt-px size-3.5 shrink-0"
          />
        )}
        {hint === undefined ? (
          <Skeleton className="h-4 w-24" />
        ) : (
          <span className="line-clamp-2">{hint}</span>
        )}
      </span>
    </>
  );

  if (!href) return <div className={className}>{content}</div>;
  return (
    <Link
      href={href}
      className={cn(
        className,
        "hover:border-foreground/20 focus-visible:ring-ring/50 focus-visible:ring-[3px]",
      )}
    >
      {content}
    </Link>
  );
}

/** A titled block of an overview page with an optional "show all" link. */
export function Panel({
  id,
  title,
  description,
  link,
  className,
  children,
}: {
  id?: string;
  title: string;
  description?: string;
  link?: { href: string; label: string };
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className={cn("flex min-w-0 flex-col", className)}>
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold">{title}</h2>
          {description && (
            <p className="text-muted-foreground text-xs">{description}</p>
          )}
        </div>
        {link && (
          <Link
            href={link.href}
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 inline-flex shrink-0 items-center gap-1 rounded-sm text-sm transition-colors outline-none focus-visible:ring-[3px]"
          >
            {link.label}
            <IconArrowRight aria-hidden="true" className="size-4" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

export function PanelEmpty({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-muted-foreground flex flex-1 items-center justify-center rounded-lg border border-dashed px-4 py-8 text-center text-sm">
      {children}
    </p>
  );
}

/** Placeholder for the two-line rows (text-sm, text-xs) of an overview list. */
export function CompactRowSkeleton() {
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <Skeleton className="size-7 shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="flex h-5 items-center">
          <Skeleton className="h-3.5 w-40 max-w-full" />
        </div>
        <div className="flex h-4 items-center">
          <Skeleton className="h-3 w-28 max-w-full" />
        </div>
      </div>
    </li>
  );
}
