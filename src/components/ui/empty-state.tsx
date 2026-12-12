import type { ReactNode } from "react";
import { cn } from "~/lib/utils";

/** Placeholder for an empty list that tells the user what to do next. */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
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
          className="bg-muted text-muted-foreground mb-2 grid size-11 place-items-center rounded-full [&_svg]:size-5"
        >
          {icon}
        </div>
      )}
      <p className="font-display text-base font-semibold">{title}</p>
      {description && (
        <p className="text-muted-foreground max-w-sm text-sm text-balance">
          {description}
        </p>
      )}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
