import { cn } from "~/lib/utils";

/**
 * The tasca mark: an inspection tag (rounded card with a punched hole) carrying
 * a tick. Inherits its colour from `currentColor`; the tick uses the primary
 * foreground so it stays legible in both themes.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
      className={cn("text-primary size-6 shrink-0", className)}
    >
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M8.5 2.5h15a6 6 0 0 1 6 6v15a6 6 0 0 1-6 6h-15a6 6 0 0 1-6-6v-15a6 6 0 0 1 6-6ZM7.25 9.5a2.25 2.25 0 1 0 4.5 0a2.25 2.25 0 1 0-4.5 0Z"
      />
      <path
        d="M10.5 17.25 14.5 21.25 22.5 12.25"
        fill="none"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-primary-foreground"
      />
    </svg>
  );
}

/** Mark plus word mark, used in the sidebar and on the sign-in page. */
export function BrandLogo({
  className,
  markClassName,
}: {
  className?: string;
  markClassName?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <BrandMark className={markClassName} />
      <span className="font-display text-lg leading-none font-semibold tracking-tight">
        tasca
      </span>
    </span>
  );
}
