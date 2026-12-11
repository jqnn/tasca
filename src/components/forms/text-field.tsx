"use client";

import * as React from "react";
import type { FieldPath, FieldValues } from "react-hook-form";
import { Input } from "~/components/ui/input";
import { FormControl, FormField } from "~/components/ui/form";
import { type BaseFieldProps, FieldRow } from "~/components/forms/field-row";

export interface TextFieldProps<
  TInput extends FieldValues,
  TOutput,
  TName extends FieldPath<TInput>,
> extends BaseFieldProps<TInput, TOutput, TName> {
  placeholder?: string;
  type?: "text" | "email" | "password" | "url" | "search" | "tel";
  autoComplete?: React.HTMLInputAutoCompleteAttribute;
  maxLength?: number;
}

/** Single-line text input bound to a string form value. */
export function TextField<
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
  type = "text",
  autoComplete,
  maxLength,
}: TextFieldProps<TInput, TOutput, TName>) {
  return (
    <FormField
      control={control}
      name={name}
      disabled={disabled}
      render={({ field }) => (
        <FieldRow label={label} description={description} required={required}>
          <FormControl>
            <Input
              {...field}
              value={(field.value as string | undefined) ?? ""}
              type={type}
              placeholder={placeholder}
              autoComplete={autoComplete}
              maxLength={maxLength}
              aria-required={required ? true : undefined}
            />
          </FormControl>
        </FieldRow>
      )}
    />
  );
}
