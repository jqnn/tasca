"use client";

import type * as React from "react";
import type { Control, FieldPath, FieldValues } from "react-hook-form";
import {
  FormDescription,
  FormItem,
  FormLabel,
  FormMessage,
} from "~/components/ui/form";

/** Props shared by all form field components. */
export interface BaseFieldProps<
  TInput extends FieldValues,
  TOutput,
  TName extends FieldPath<TInput>,
> {
  control: Control<TInput, unknown, TOutput>;
  name: TName;
  label: string;
  /** Helper text rendered below the control and linked via aria-describedby. */
  description?: string;
  /** Marks the field as required (visual asterisk + `aria-required`). */
  required?: boolean;
  disabled?: boolean;
}

/**
 * Stacked dialog row: label (with optional required asterisk) above the
 * control, followed by the optional description and the validation message.
 * Must be rendered inside a `FormField` render callback.
 */
export function FieldRow({
  label,
  description,
  required,
  children,
}: {
  label: string;
  description?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <FormItem className="gap-1.5">
      <FormLabel className="gap-1">
        {label}
        {required && (
          <span aria-hidden="true" className="text-destructive">
            *
          </span>
        )}
      </FormLabel>
      {children}
      {description && (
        <FormDescription className="text-xs">{description}</FormDescription>
      )}
      <FormMessage className="text-xs" />
    </FormItem>
  );
}
