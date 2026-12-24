"use client";

import { useTranslations } from "next-intl";
import { useDelayedFlag } from "~/hooks/use-delayed-flag";
import { cn } from "~/lib/utils";

type SpinnerProps = {
  /**
   * Whether something is loading. Keep the spinner mounted and switch this:
   * it appears only after half a second and then never just blinks.
   */
  active: boolean;
  /** Accessible label announced to screen readers; defaults to "Loading…". */
  label?: string;
  className?: string;
};

/** Inline loading indicator that fills the available width. */
export default function Spinner({ active, label, className }: SpinnerProps) {
  const t = useTranslations("common");
  const visible = useDelayedFlag(active);
  if (!visible) return null;

  return (
    <div
      role="status"
      className={cn("flex w-full items-center justify-center py-8", className)}
    >
      <div
        aria-hidden="true"
        className="border-primary/25 border-t-primary size-7 animate-spin rounded-full border-[3px] border-solid"
      />
      <span className="sr-only">{label ?? t("loading")}</span>
    </div>
  );
}
