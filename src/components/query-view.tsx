"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { IconAlertTriangle } from "@tabler/icons-react";
import { Button } from "~/components/ui/button";
import { ErrorState } from "~/components/ui/error-state";
import { cn } from "~/lib/utils";

/** The parts of a tRPC query result a view needs. */
export interface QueryLike<TData> {
  data: TData | undefined;
  error: unknown;
  isError: boolean;
  isFetching: boolean;
  isPlaceholderData: boolean;
  refetch: () => Promise<unknown>;
}

/**
 * Keeps the previous rows visible but faded while the ones for a new filter
 * load, instead of taking them away. The short delay keeps quick answers from
 * flickering.
 */
export function StaleContent({
  stale,
  children,
  className,
}: {
  stale: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      aria-busy={stale || undefined}
      className={cn(
        "transition-opacity duration-200",
        stale && "opacity-50 delay-150",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Says that loaded content could not be refreshed and may be out of date. */
export function StaleNotice({ query }: { query: QueryLike<unknown> }) {
  const t = useTranslations("errors");
  return (
    <div
      role="status"
      className="border-signal/40 bg-signal-soft/60 mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-1.5 text-sm"
    >
      <IconAlertTriangle
        aria-hidden="true"
        className="text-signal-foreground size-4 shrink-0"
      />
      <span className="min-w-0 flex-1 basis-48">{t("stale")}</span>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        loading={query.isFetching}
        onClick={() => void query.refetch()}
      >
        {t("retry")}
      </Button>
    </div>
  );
}

/**
 * Renders one box of loaded data in whichever state it is in, so no screen
 * forgets one:
 * - loading: `loading`, a skeleton shaped like the content
 * - failed: what failed and "Try again", only in place of this box
 * - loaded: `children`, faded while the data for a new filter loads
 * - loaded, but refreshing failed: the content stays, with a notice
 *
 * `data === undefined` always means "not known yet", never "empty"; the empty
 * state is up to `children`.
 */
export function QueryView<TData>({
  query,
  errorTitle,
  loading,
  size,
  className,
  children,
}: {
  query: QueryLike<TData>;
  /** What failed, e.g. "The projects could not be loaded". */
  errorTitle: string;
  loading: ReactNode;
  size?: "default" | "compact";
  className?: string;
  children: (data: TData) => ReactNode;
}) {
  if (query.data === undefined) {
    return query.isError ? (
      <ErrorState
        title={errorTitle}
        error={query.error}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
        size={size}
      />
    ) : (
      loading
    );
  }

  return (
    <StaleContent stale={query.isPlaceholderData} className={className}>
      {query.isError && <StaleNotice query={query} />}
      {children(query.data)}
    </StaleContent>
  );
}
