import { useTranslations } from "next-intl";
import { cn } from "~/lib/utils";

type SpinnerProps = {
  /** Accessible label announced to screen readers; defaults to "Loading…". */
  label?: string;
  className?: string;
};

/** Inline loading indicator that fills the available width. */
export default function Spinner({ label, className }: SpinnerProps) {
  const t = useTranslations("common");

  return (
    <div
      role="status"
      className={cn("flex w-full items-center justify-center py-8", className)}
    >
      <div
        aria-hidden="true"
        className="border-primary size-10 animate-spin rounded-full border-4 border-solid border-t-transparent"
      />
      <span className="sr-only">{label ?? t("loading")}</span>
    </div>
  );
}
