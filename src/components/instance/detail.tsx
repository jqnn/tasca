import * as React from "react";
import type { ReactNode } from "react";

/** A titled block on a process or project page. */
export function DetailSection({
  title,
  hint,
  actions,
  children,
}: {
  title: string;
  hint?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const id = React.useId();

  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div>
          <h2 id={id} className="font-display text-lg font-semibold">
            {title}
          </h2>
          {hint && <p className="text-muted-foreground text-sm">{hint}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

/**
 * Floating bar at the bottom of an open process or project. It says what is
 * still missing before the work can be completed, next to the action itself.
 */
export function CompletionBar({
  icon,
  message,
  action,
}: {
  icon: ReactNode;
  message: string;
  action: ReactNode;
}) {
  return (
    <div className="sticky bottom-4 z-10 mt-10">
      <div className="bg-background/95 supports-[backdrop-filter]:bg-background/80 flex items-center gap-3 rounded-xl border py-2.5 pr-2.5 pl-4 shadow-lg backdrop-blur">
        <span aria-hidden="true" className="shrink-0 [&_svg]:size-5">
          {icon}
        </span>
        <p className="min-w-0 flex-1 text-sm" aria-live="polite">
          {message}
        </p>
        <div className="shrink-0">{action}</div>
      </div>
    </div>
  );
}
