import * as React from "react";
import type { ProjectStatusColor } from "~/lib/project-status";
import { cn } from "~/lib/utils";

/** Literal class names per color, so Tailwind picks them up. */
const COLOR_CLASSES: Record<ProjectStatusColor, { dot: string; chip: string }> =
  {
    gray: {
      dot: "bg-stone-400 dark:bg-stone-500",
      chip: "bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300",
    },
    blue: {
      dot: "bg-sky-500",
      chip: "bg-sky-50 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
    },
    violet: {
      dot: "bg-violet-500",
      chip: "bg-violet-50 text-violet-800 dark:bg-violet-950 dark:text-violet-300",
    },
    amber: {
      dot: "bg-amber-500",
      chip: "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
    },
    orange: {
      dot: "bg-orange-500",
      chip: "bg-orange-50 text-orange-800 dark:bg-orange-950 dark:text-orange-300",
    },
    red: {
      dot: "bg-red-500",
      chip: "bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-300",
    },
    green: {
      dot: "bg-emerald-500",
      chip: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
    },
    teal: {
      dot: "bg-teal-600 dark:bg-teal-500",
      chip: "bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-300",
    },
  };

function classesOf(color: string) {
  return COLOR_CLASSES[color as ProjectStatusColor] ?? COLOR_CLASSES.gray;
}

/** Small colored dot of a status color. */
export function StatusDot({
  color,
  className,
}: {
  color: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block size-2 shrink-0 rounded-full",
        classesOf(color).dot,
        className,
      )}
    />
  );
}

/** Pill with the status name in its color. */
export const StatusChip = React.forwardRef<
  HTMLSpanElement,
  React.ComponentProps<"span"> & { name: string; color: string }
>(function StatusChip({ name, color, className, children, ...props }, ref) {
  return (
    <span
      ref={ref}
      className={cn(
        "inline-flex h-6 max-w-44 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap",
        classesOf(color).chip,
        className,
      )}
      {...props}
    >
      <StatusDot color={color} className="size-1.5" />
      <span className="truncate">{name}</span>
      {children}
    </span>
  );
});
