"use client";

import * as React from "react";
import type { ReactNode } from "react";
import { Checkbox } from "~/components/ui/checkbox";
import { StepText } from "~/components/instance/step-text";
import { cn } from "~/lib/utils";

/**
 * One step of a checklist. The title is the checkbox label and as wide as the
 * row, so it is an easy hit target on touch screens. The instructions below
 * it are not: they can have links and commands, and text to select.
 */
export function ChecklistItem({
  anchor,
  number,
  title,
  description,
  people,
  checked,
  onCheckedChange,
  disabled = false,
  meta,
  aside,
  footer,
  skipped = false,
}: {
  /** Id of the row, so links can lead to it. */
  anchor?: string;
  number?: number;
  title: string;
  /** Instructions; see `~/lib/step-text` for what they can contain. */
  description?: string | null;
  /** Below the instructions: who takes care of the step, and until when. */
  people?: ReactNode;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  /** Small trailing info, e.g. when the step was ticked. */
  meta?: ReactNode;
  /** Trailing control that is not part of the label, e.g. a menu. */
  aside?: ReactNode;
  /** Full-width content below the step, e.g. its note. */
  footer?: ReactNode;
  /** Marked as not applicable: shown struck through. */
  skipped?: boolean;
}) {
  const id = React.useId();
  const descriptionId = React.useId();
  const instructions = description?.trim() ? description : null;

  return (
    <li
      id={anchor}
      className={cn(
        // stops below the sticky header of the team
        "flex scroll-mt-28 flex-wrap items-start gap-x-3 gap-y-2 px-4 py-3.5 transition-colors sm:flex-nowrap",
        // the footer always gets a line of its own
        footer && "sm:flex-wrap",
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
        aria-describedby={instructions ? descriptionId : undefined}
        className="mt-0.5 size-5 rounded-[5px]"
      />
      <div className="min-w-0 flex-1 basis-40">
        <label
          htmlFor={id}
          className={cn(
            "block font-medium wrap-anywhere transition-colors",
            disabled ? "cursor-default" : "cursor-pointer",
            (checked || skipped) && "text-muted-foreground",
            skipped && "line-through decoration-1",
          )}
        >
          {title}
        </label>
        {instructions && (
          <div className="mt-0.5">
            <StepText id={descriptionId} text={instructions} />
          </div>
        )}
        {people && <div className="mt-2">{people}</div>}
      </div>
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
