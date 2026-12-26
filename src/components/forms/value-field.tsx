"use client";

import * as React from "react";
import type { FieldPath, FieldValues } from "react-hook-form";
import type { FieldType } from "@prisma/client";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { FormControl, FormField } from "~/components/ui/form";
import { DateField } from "~/components/forms/date-field";
import { type BaseFieldProps, FieldRow } from "~/components/forms/field-row";
import { TextField } from "~/components/forms/text-field";
import { FIELD_VALUE_MAX } from "~/lib/validators/limits";

/** A select has no empty value, so "nothing" needs one of its own. */
const NONE = "__none__";

export interface ValueFieldProps<
  TInput extends FieldValues,
  TOutput,
  TName extends FieldPath<TInput>,
> extends BaseFieldProps<TInput, TOutput, TName> {
  fieldType: FieldType;
  /** Choices of a SELECT field. */
  options: readonly string[];
  /** The entry of a choice list that stands for no value. */
  noneLabel: string;
  placeholder?: string;
}

/**
 * A value for a process field, entered the way its type needs. Bound to the
 * string processes store, `""` for none.
 */
export function ValueField<
  TInput extends FieldValues,
  TOutput,
  TName extends FieldPath<TInput>,
>({
  fieldType,
  options,
  noneLabel,
  placeholder,
  ...props
}: ValueFieldProps<TInput, TOutput, TName>) {
  if (fieldType === "DATE") return <DateField {...props} />;
  if (fieldType !== "SELECT") {
    return (
      <TextField
        {...props}
        type={fieldType === "NUMBER" ? "number" : "text"}
        placeholder={placeholder}
        maxLength={FIELD_VALUE_MAX}
      />
    );
  }

  const { control, name, label, description, required, disabled } = props;
  return (
    <FormField
      control={control}
      name={name}
      disabled={disabled}
      render={({ field }) => (
        <FieldRow label={label} description={description} required={required}>
          <Select
            name={field.name}
            // a choice that no longer exists counts as none
            value={options.includes(field.value) ? field.value : NONE}
            onValueChange={(value) => {
              // Radix reports "" when the options change; not a choice
              if (value === "") return;
              field.onChange(value === NONE ? "" : value);
            }}
            disabled={field.disabled}
          >
            <FormControl>
              <SelectTrigger
                ref={field.ref}
                onBlur={field.onBlur}
                className="w-full"
              >
                <SelectValue />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              <SelectItem value={NONE}>
                <span className="text-muted-foreground">{noneLabel}</span>
              </SelectItem>
              {options.map((option) => (
                <SelectItem key={option} value={option}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FieldRow>
      )}
    />
  );
}
