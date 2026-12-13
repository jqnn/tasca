"use client";

import * as React from "react";
import type { FieldPath, FieldValues } from "react-hook-form";
import { Textarea } from "~/components/ui/textarea";
import { FormControl, FormField } from "~/components/ui/form";
import { type BaseFieldProps, FieldRow } from "~/components/forms/field-row";

export interface TextareaFieldProps<
  TInput extends FieldValues,
  TOutput,
  TName extends FieldPath<TInput>,
> extends BaseFieldProps<TInput, TOutput, TName> {
  placeholder?: string;
  maxLength?: number;
  className?: string;
}

/** Multi-line text input bound to a string form value. */
export function TextareaField<
  TInput extends FieldValues,
  TOutput,
  TName extends FieldPath<TInput>,
>({
  control,
  name,
  label,
  description,
  required,
  disabled,
  placeholder,
  maxLength,
  className,
}: TextareaFieldProps<TInput, TOutput, TName>) {
  return (
    <FormField
      control={control}
      name={name}
      disabled={disabled}
      render={({ field }) => (
        <FieldRow label={label} description={description} required={required}>
          <FormControl>
            <Textarea
              {...field}
              value={(field.value as string | undefined) ?? ""}
              placeholder={placeholder}
              maxLength={maxLength}
              aria-required={required ? true : undefined}
              className={className}
            />
          </FormControl>
        </FieldRow>
      )}
    />
  );
}
