"use client";

import type { InstanceStatus } from "@prisma/client";
import { IconCheck } from "@tabler/icons-react";
import { useTranslations } from "next-intl";
import { beautifyInstanceStatus, cn } from "~/lib/utils";

/** Amber for open work, petrol with a tick for completed work. */
export function StatusBadge({
  status,
  className,
}: {
  status: InstanceStatus;
  className?: string;
}) {
  const t = useTranslations();
  const completed = status === "COMPLETED";

  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap",
        completed
          ? "bg-accent text-accent-foreground"
          : "bg-signal-soft text-signal-foreground",
        className,
      )}
    >
      {completed ? (
        <IconCheck className="size-3.5" stroke={2.5} aria-hidden="true" />
      ) : (
        <span aria-hidden="true" className="bg-signal size-1.5 rounded-full" />
      )}
      {beautifyInstanceStatus(t, status)}
    </span>
  );
}
