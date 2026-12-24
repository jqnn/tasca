"use client";

import * as React from "react";
import { IconAlertCircle } from "@tabler/icons-react";
import type { Translator } from "~/lib/i18n";
import { describeError } from "~/lib/errors";
import { ErrorId } from "~/components/ui/error-state";
import { cn } from "~/lib/utils";

export type SubmitError = { message: string; id: string | null };

/** What to tell the user about a failed submission. */
export function submitErrorOf(t: Translator, error: unknown): SubmitError {
  const { cause, id } = describeError(error);
  return { message: t(`errors.cause.${cause}`), id };
}

/**
 * Error of a whole form, shown above its fields. It scrolls into view, since
 * the submit button that caused it is at the other end of the form.
 */
export function FormError({
  id,
  error,
  className,
}: {
  id?: string;
  error: SubmitError | null;
  className?: string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (error) ref.current?.scrollIntoView({ block: "nearest" });
  }, [error]);

  return (
    // always present, so screen readers announce a message that appears
    <div
      ref={ref}
      id={id}
      role="alert"
      className={cn("empty:hidden", className)}
    >
      {error && (
        <div className="border-destructive/30 bg-destructive/5 flex gap-2 rounded-lg border px-3 py-2.5 text-sm">
          <IconAlertCircle
            className="text-destructive mt-0.5 size-4 shrink-0"
            aria-hidden="true"
          />
          <div className="flex min-w-0 flex-col items-start gap-0.5">
            <p className="text-destructive wrap-anywhere">{error.message}</p>
            {error.id && <ErrorId id={error.id} />}
          </div>
        </div>
      )}
    </div>
  );
}
