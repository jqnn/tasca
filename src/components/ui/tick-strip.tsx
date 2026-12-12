import { cn } from "~/lib/utils";

/** Above this many tasks the segments get too thin and a plain bar is used. */
const MAX_SEGMENTS = 32;

/**
 * Progress of a checklist, drawn as one segment per task: filled segments are
 * done, the rest are still open. It doubles as an at-a-glance count, which a
 * plain percentage bar does not give.
 */
export function TickStrip({
  done,
  total,
  label,
  size = "sm",
  className,
}: {
  done: number;
  total: number;
  /** Accessible description, e.g. "5 of 9 tasks done". */
  label: string;
  size?: "sm" | "lg";
  className?: string;
}) {
  const height = size === "lg" ? "h-2.5" : "h-1.5";
  const segmented = total > 0 && total <= MAX_SEGMENTS;
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;

  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={Math.max(total, 1)}
      aria-valuenow={done}
      aria-valuetext={label}
      aria-label={label}
      className={cn("flex w-full gap-[3px]", height, className)}
    >
      {segmented ? (
        Array.from({ length: total }, (_, index) => (
          <span
            key={index}
            className={cn(
              "flex-1 rounded-[2px] transition-colors duration-300",
              index < done ? "bg-primary" : "bg-foreground/10",
            )}
          />
        ))
      ) : (
        <span className="bg-foreground/10 relative flex-1 overflow-hidden rounded-[2px]">
          <span
            className="bg-primary absolute inset-y-0 left-0 transition-[width] duration-300"
            style={{ width: `${percent}%` }}
          />
        </span>
      )}
    </div>
  );
}
