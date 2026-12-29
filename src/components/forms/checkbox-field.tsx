"use client";

import * as React from "react";
import type { FieldPath, FieldValues } from "react-hook-form";
import { Checkbox } from "~/components/ui/checkbox";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "~/components/ui/form";
import type { BaseFieldProps } from "~/components/forms/field-row";

/** Checkbox bound to a boolean form value, with its label beside it. */
export function CheckboxField<
  TInput extends FieldValues,
  TOutput,
  TName extends FieldPath<TInput>,
>({
  control,
  name,
  label,
  description,
  disabled,
}: Omit<BaseFieldProps<TInput, TOutput, TName>, "required">) {
  return (
    <FormField
      control={control}
      name={name}
      disabled={disabled}
      render={({ field }) => (
        <FormItem className="grid-cols-[auto_minmax(0,1fr)] gap-x-2.5 gap-y-1">
          <FormControl>
            <Checkbox
              ref={field.ref}
              name={field.name}
              checked={field.value === true}
              onCheckedChange={(checked) => field.onChange(checked === true)}
              onBlur={field.onBlur}
              disabled={field.disabled}
            />
          </FormControl>
          <FormLabel>{label}</FormLabel>
          {description && (
            <FormDescription className="col-start-2 text-xs">
              {description}
            </FormDescription>
          )}
          <FormMessage className="col-start-2 text-xs" />
        </FormItem>
      )}
    />
  );
}
