"use client";

import * as React from "react";
import type { FieldPath, FieldValues } from "react-hook-form";
import { Input } from "~/components/ui/input";
import { FormControl, FormField } from "~/components/ui/form";
import { type BaseFieldProps, FieldRow } from "~/components/forms/field-row";

export interface NumberFieldProps<
  TInput extends FieldValues,
  TOutput,
  TName extends FieldPath<TInput>,
> extends BaseFieldProps<TInput, TOutput, TName> {
  placeholder?: string;
  min?: number;
  max?: number;
  step?: number;
}

/**
 * Numeric input bound to a `number | undefined` form value. An empty input
 * yields `undefined` (→ "required"), unparsable input yields `NaN`.
 */
export function NumberField<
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
  min,
  max,
  step,
}: NumberFieldProps<TInput, TOutput, TName>) {
  return (
    <FormField
      control={control}
      name={name}
      disabled={disabled}
      render={({ field }) => {
        const value = field.value as number | undefined;
        return (
          <FieldRow label={label} description={description} required={required}>
            <FormControl>
              <Input
                {...field}
                type="number"
                inputMode="numeric"
                value={value === undefined || Number.isNaN(value) ? "" : value}
                onChange={(event) =>
                  field.onChange(
                    event.target.value === ""
                      ? undefined
                      : event.target.valueAsNumber,
                  )
                }
                placeholder={placeholder}
                min={min}
                max={max}
                step={step}
                aria-required={required ? true : undefined}
              />
            </FormControl>
          </FieldRow>
        );
      }}
    />
  );
}
