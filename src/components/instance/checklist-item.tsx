"use client";

import * as React from "react";
import type { ReactNode } from "react";
import { Checkbox } from "~/components/ui/checkbox";
import { cn } from "~/lib/utils";

/**
 * One step of a checklist. The whole text is the checkbox label, so the
 * entire row is a large, easy hit target on touch screens.
 */
export function ChecklistItem({
  number,
  title,
  description,
  checked,
  onCheckedChange,
  disabled = false,
  meta,
  aside,
  footer,
  skipped = false,
}: {
  number?: number;
  title: string;
  description?: string | null;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  /** Small trailing info, e.g. when the step was ticked. */
  meta?: ReactNode;
  /** Trailing control that is not part of the label, e.g. an assignee picker. */
  aside?: ReactNode;
  /** Full-width content below the step, e.g. its note. */
  footer?: ReactNode;
  /** Marked as not applicable: shown struck through. */
  skipped?: boolean;
}) {
  const id = React.useId();
  const descriptionId = React.useId();
  const hasDescription = !!description?.trim();

  return (
    <li
      className={cn(
        "flex flex-wrap items-start gap-x-3 gap-y-2 px-4 py-3.5 transition-colors sm:flex-nowrap",
        checked || skipped ? "bg-muted/40" : "has-[label:hover]:bg-muted/30",
      )}
    >
      {number !== undefined && (
        <span
          aria-hidden="true"
          className="text-muted-foreground mt-0.5 w-5 shrink-0 text-right text-sm tabular-nums"
        >
          {number}
        </span>
      )}
      <Checkbox
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(value) => onCheckedChange(value === true)}
        aria-describedby={hasDescription ? descriptionId : undefined}
        className="mt-0.5 size-5 rounded-[5px]"
      />
      <label
        htmlFor={id}
        className={cn(
          "min-w-0 flex-1 basis-40",
          disabled ? "cursor-default" : "cursor-pointer",
        )}
      >
        <span
          className={cn(
            "block font-medium wrap-anywhere transition-colors",
            (checked || skipped) && "text-muted-foreground",
            skipped && "line-through decoration-1",
          )}
        >
          {title}
        </span>
        {hasDescription && (
          <span
            id={descriptionId}
            className="text-muted-foreground mt-0.5 block text-sm text-pretty wrap-anywhere"
          >
            {description}
          </span>
        )}
      </label>
      {meta && (
        <span className="text-muted-foreground mt-1 ml-auto shrink-0 text-xs whitespace-nowrap tabular-nums">
          {meta}
        </span>
      )}
      {aside && <div className="ml-auto shrink-0 sm:ml-0">{aside}</div>}
      {footer && (
        <div
          className={cn(
            "min-w-0 basis-full",
            number !== undefined ? "pl-16" : "pl-8",
          )}
        >
          {footer}
        </div>
      )}
    </li>
  );
}
