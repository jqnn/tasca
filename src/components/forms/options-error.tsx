"use client";

import { useTranslations } from "next-intl";
import { IconAlertCircle } from "@tabler/icons-react";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";

/**
 * One line below a select or filter whose choices could not be loaded, with a
 * way to try again. Renders nothing while everything is fine.
 */
export function OptionsError({
  query,
  message,
  className,
}: {
  query: {
    data: unknown;
    isError: boolean;
    isFetching: boolean;
    refetch: () => Promise<unknown>;
  };
  /** Defaults to "The options could not be loaded." */
  message?: string;
  className?: string;
}) {
  const t = useTranslations();
  if (!query.isError || query.data !== undefined) return null;

  return (
    <div
      role="alert"
      className={cn(
        "text-destructive flex flex-wrap items-center gap-x-1.5 text-xs",
        className,
      )}
    >
      <IconAlertCircle aria-hidden="true" className="size-4 shrink-0" />
      {message ?? t("forms.select.errorHint")}
      <Button
        type="button"
        variant="link"
        size="sm"
        className="h-6 px-1 text-xs"
        loading={query.isFetching}
        onClick={() => void query.refetch()}
      >
        {t("errors.retry")}
      </Button>
    </div>
  );
}
