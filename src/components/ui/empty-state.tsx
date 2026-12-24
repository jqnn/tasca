"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { IconCircleCheck, IconSearchOff, IconX } from "@tabler/icons-react";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";

/**
 * Placeholder for an empty list that tells the user what to do next: a short
 * headline, one sentence on what goes here and how, and one button that does
 * exactly that. See `NoMatches` and `AllDone` for the other two reasons a
 * list can be empty.
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  tone = "neutral",
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  tone?: "neutral" | "success";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-6 py-14 text-center",
        className,
      )}
    >
      {icon && (
        <div
          aria-hidden="true"
          className={cn(
            "mb-2 grid size-11 place-items-center rounded-full [&_svg]:size-5",
            tone === "success"
              ? "bg-accent text-accent-foreground"
              : "bg-muted text-muted-foreground",
          )}
        >
          {icon}
        </div>
      )}
      <p className="font-display text-base font-semibold">{title}</p>
      {description && (
        <p className="text-muted-foreground max-w-sm text-sm text-balance wrap-anywhere">
          {description}
        </p>
      )}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

/** Nothing matches a search or filter; offers to clear it. */
export function NoMatches({
  query = "",
  onClear,
  className,
}: {
  /** What was searched for; leave out when only filters are set. */
  query?: string;
  onClear: () => void;
  className?: string;
}) {
  const t = useTranslations("components.list");
  const term = query.trim();

  return (
    <EmptyState
      icon={<IconSearchOff />}
      title={t("noMatches.title")}
      description={
        term
          ? t("noMatches.description", { query: term })
          : t("noMatches.filtered")
      }
      action={
        <Button type="button" variant="outline" onClick={onClear}>
          <IconX aria-hidden="true" />
          {term ? t("noMatches.clear") : t("noMatches.reset")}
        </Button>
      }
      className={className}
    />
  );
}

/** Everything is done: says so instead of looking like a fresh start. */
export function AllDone({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <EmptyState
      tone="success"
      icon={<IconCircleCheck />}
      title={title}
      description={description}
      action={action}
    />
  );
}
