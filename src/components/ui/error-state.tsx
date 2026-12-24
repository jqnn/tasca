"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import {
  IconAlertTriangle,
  IconPlugConnectedX,
  IconRefresh,
} from "@tabler/icons-react";
import { CopyButton } from "~/components/copy-button";
import { Button } from "~/components/ui/button";
import { describeError } from "~/lib/errors";
import { cn } from "~/lib/utils";

/** The id under which the server logged an error, with a copy button. */
export function ErrorId({ id, className }: { id: string; className?: string }) {
  const t = useTranslations("errors");
  return (
    <span
      className={cn(
        "text-muted-foreground inline-flex items-center gap-1 text-xs",
        className,
      )}
    >
      {t("id")}
      <code className="font-mono select-all">{id}</code>
      <CopyButton
        value={id}
        label={t("copyId")}
        variant="ghost"
        iconOnly
        className="size-6"
      />
    </span>
  );
}

/**
 * Stands in for the one box that could not be loaded: what failed, why and
 * whose fault it is, a way to try again and, for unexpected errors, an id to
 * send to support. Everything around the box stays usable.
 */
export function ErrorState({
  title,
  error,
  id,
  onRetry,
  retrying = false,
  action,
  size = "default",
  className,
}: {
  /** What failed, e.g. "The projects could not be loaded". */
  title: string;
  error: unknown;
  /** Overrides the id found in `error`. */
  id?: string | null;
  onRetry?: () => void;
  retrying?: boolean;
  /** Another way out, shown next to "Try again". */
  action?: ReactNode;
  /** `compact` for small boxes such as a section of a side panel. */
  size?: "default" | "compact";
  className?: string;
}) {
  const t = useTranslations("errors");
  const described = describeError(error);
  const errorId = id ?? described.id;
  const compact = size === "compact";
  const Icon =
    described.cause === "offline" || described.cause === "network"
      ? IconPlugConnectedX
      : IconAlertTriangle;

  return (
    <div
      role="alert"
      className={cn(
        "flex w-full rounded-lg border",
        compact
          ? "items-start gap-3 p-3 text-left"
          : "flex-col items-center justify-center gap-2 px-6 py-14 text-center",
        className,
      )}
    >
      <div
        aria-hidden="true"
        className={cn(
          "bg-destructive/10 text-destructive grid shrink-0 place-items-center rounded-full",
          compact ? "size-7 [&_svg]:size-4" : "mb-2 size-11 [&_svg]:size-5",
        )}
      >
        <Icon />
      </div>
      <div
        className={cn(
          "flex min-w-0 flex-col",
          compact ? "flex-1 items-start gap-1" : "items-center gap-2",
        )}
      >
        <p
          className={cn(
            compact
              ? "text-sm font-medium"
              : "font-display text-base font-semibold",
          )}
        >
          {title}
        </p>
        <p
          className={cn(
            "text-muted-foreground max-w-md text-balance",
            compact ? "text-xs" : "text-sm",
          )}
        >
          {t(`cause.${described.cause}`)}
        </p>
        {(onRetry ?? action) && (
          <div
            className={cn(
              "flex flex-wrap items-center gap-2",
              compact ? "mt-1" : "mt-3 justify-center",
            )}
          >
            {onRetry && (
              <Button
                type="button"
                variant="outline"
                size={compact ? "sm" : "default"}
                loading={retrying}
                onClick={onRetry}
              >
                <IconRefresh aria-hidden="true" />
                {t("retry")}
              </Button>
            )}
            {action}
          </div>
        )}
        {errorId && (
          <div
            className={cn(
              "text-muted-foreground flex flex-col text-xs",
              compact ? "items-start" : "mt-2 items-center",
            )}
          >
            {!compact && <span>{t("idHint")}</span>}
            <ErrorId id={errorId} />
          </div>
        )}
      </div>
    </div>
  );
}
