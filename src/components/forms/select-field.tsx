"use client";

import * as React from "react";
import type { FieldPath, FieldValues } from "react-hook-form";
import { useTranslations } from "next-intl";
import { OptionsError } from "~/components/forms/options-error";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { FormControl, FormField } from "~/components/ui/form";
import { type BaseFieldProps, FieldRow } from "~/components/forms/field-row";

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectFieldProps<
  TInput extends FieldValues,
  TOutput,
  TName extends FieldPath<TInput>,
> extends BaseFieldProps<TInput, TOutput, TName> {
  options: readonly SelectOption[];
  placeholder?: string;
  /**
   * The query that loads `options`: while it is pending the select says so,
   * and when it failed the user can try again right there.
   */
  query?: {
    data: unknown;
    isPending: boolean;
    isError: boolean;
    isFetching: boolean;
    refetch: () => Promise<unknown>;
  };
  /** Called after the form value changed, e.g. to reset a dependent field. */
  onValueChange?: (value: string) => void;
}

/** Radix select bound to a string form value (`""` means "nothing chosen"). */
export function SelectField<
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
  options,
  placeholder,
  query,
  onValueChange,
}: SelectFieldProps<TInput, TOutput, TName>) {
  const t = useTranslations("forms.select");
  const loading = query?.isPending === true;
  const failed = query?.isError === true && query.data === undefined;
  const nothing = loading || failed || options.length === 0;

  return (
    <FormField
      control={control}
      name={name}
      disabled={disabled}
      render={({ field }) => (
        <FieldRow label={label} description={description} required={required}>
          <Select
            name={field.name}
            // a value without its option (still loading) shows the placeholder
            value={
              options.some((option) => option.value === field.value)
                ? field.value
                : ""
            }
            onValueChange={(value) => {
              // Radix reports "" when the options change; not a choice
              if (value === "") return;
              field.onChange(value);
              onValueChange?.(value);
            }}
            disabled={field.disabled === true || nothing}
          >
            <FormControl>
              <SelectTrigger
                ref={field.ref}
                onBlur={field.onBlur}
                className="w-full"
                aria-required={required ? true : undefined}
                aria-busy={loading || undefined}
              >
                <SelectValue
                  placeholder={
                    loading
                      ? t("loading")
                      : failed
                        ? t("error")
                        : nothing
                          ? t("empty")
                          : (placeholder ?? t("placeholder"))
                  }
                />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {query && <OptionsError query={query} />}
        </FieldRow>
      )}
    />
  );
}
