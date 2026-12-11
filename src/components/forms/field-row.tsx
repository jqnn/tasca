"use client";

import * as React from "react";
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
 * Two-column dialog row: right-aligned label, control spanning three columns,
 * then the optional description and the field's validation message.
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
    <FormItem className="grid grid-cols-4 items-center gap-x-4 gap-y-1">
      <FormLabel className="justify-end text-right">
        {label}
        {required && (
          <span aria-hidden="true" className="text-destructive">
            *
          </span>
        )}
      </FormLabel>
      <div className="col-span-3">{children}</div>
      {description && (
        <FormDescription className="col-span-3 col-start-2 text-xs">
          {description}
        </FormDescription>
      )}
      <FormMessage className="col-span-3 col-start-2" />
    </FormItem>
  );
}
