"use client";

import type { ReactNode } from "react";
import { cn } from "~/lib/utils";

/**
 * A small set of mutually exclusive toggle buttons, e.g. "Open | All".
 * Each option is a pressed/unpressed button so it works with plain Tab focus.
 */
export function SegmentedControl<T extends string>({
  value,
  onValueChange,
  options,
  label,
  className,
}: {
  value: T;
  onValueChange: (value: T) => void;
  /** `icon` is shown before the label (decorative). */
  options: readonly { value: T; label: string; icon?: ReactNode }[];
  /** Accessible name of the group. */
  label: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "bg-muted inline-flex h-9 shrink-0 items-center rounded-md p-0.5",
        className,
      )}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onValueChange(option.value)}
            className={cn(
              "focus-visible:ring-ring/50 inline-flex h-8 items-center gap-1.5 rounded-[5px] px-3 text-sm font-medium whitespace-nowrap transition-colors outline-none hover:cursor-pointer focus-visible:ring-[3px] [&_svg]:size-4 [&_svg]:shrink-0",
              active
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.icon && <span aria-hidden="true">{option.icon}</span>}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
