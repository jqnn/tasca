"use client";

import * as React from "react";
import type { FieldPath, FieldValues } from "react-hook-form";
import SearchDropdown from "~/components/search";
import {
  FormField,
  FormItem,
  FormMessage,
  useFormField,
} from "~/components/ui/form";
import type { BaseFieldProps } from "~/components/forms/field-row";

interface SearchItem {
  id: number;
  name: string;
}

function SearchControl({
  label,
  items,
  required,
  onSelect,
  onBlur,
}: {
  label: string;
  items: SearchItem[];
  required?: boolean;
  onSelect: (item: SearchItem) => void;
  onBlur: () => void;
}) {
  const { formItemId, formMessageId, error } = useFormField();

  return (
    <SearchDropdown
      id={formItemId}
      data={items}
      label={label}
      setSelected={onSelect}
      inputProps={{
        "aria-invalid": !!error,
        "aria-describedby": error ? formMessageId : undefined,
        "aria-required": required ? true : undefined,
        onBlur,
      }}
    />
  );
}

/** Accessible search combobox bound to the `id` of the selected item. */
export function SearchField<
  TInput extends FieldValues,
  TOutput,
  TName extends FieldPath<TInput>,
>({
  control,
  name,
  label,
  required,
  disabled,
  items,
}: Omit<BaseFieldProps<TInput, TOutput, TName>, "description"> & {
  items: SearchItem[];
}) {
  return (
    <FormField
      control={control}
      name={name}
      disabled={disabled}
      render={({ field }) => (
        <FormItem className="gap-1">
          <SearchControl
            label={label}
            items={items}
            required={required}
            onSelect={(item) => field.onChange(item.id)}
            onBlur={field.onBlur}
          />
          <FormMessage className="ml-[25%] pl-4" />
        </FormItem>
      )}
    />
  );
}
