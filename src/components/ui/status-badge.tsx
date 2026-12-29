"use client";

import type { ProcessStatus } from "@prisma/client";
import { IconBan, IconCheck } from "@tabler/icons-react";
import { useTranslations } from "next-intl";
import { beautifyProcessStatus, cn } from "~/lib/utils";

/**
 * Amber for open work, petrol with a tick for completed work, grey for a
 * cancelled process.
 */
export function StatusBadge({
  status,
  className,
}: {
  status: ProcessStatus;
  className?: string;
}) {
  const t = useTranslations();

  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap",
        status === "COMPLETED" && "bg-accent text-accent-foreground",
        status === "OPEN" && "bg-signal-soft text-signal-foreground",
        status === "CANCELLED" && "bg-muted text-muted-foreground",
        className,
      )}
    >
      {status === "COMPLETED" ? (
        <IconCheck className="size-3.5" stroke={2.5} aria-hidden="true" />
      ) : status === "CANCELLED" ? (
        <IconBan className="size-3.5" aria-hidden="true" />
      ) : (
        <span aria-hidden="true" className="bg-signal size-1.5 rounded-full" />
      )}
      {beautifyProcessStatus(t, status)}
    </span>
  );
}
