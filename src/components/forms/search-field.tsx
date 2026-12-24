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

interface RemoteSearchProps {
  /** Called with the trimmed input; see `SearchDropdown`. */
  onQueryChange?: (query: string) => void;
  /** Filter `items` on the client (default `true`). */
  filter?: boolean;
  /** State of loading `items`; see `SearchDropdown`. */
  status?: "ready" | "loading" | "error";
  onRetry?: () => void;
}

function SearchControl({
  label,
  items,
  required,
  onSelect,
  onBlur,
  onQueryChange,
  filter,
  status,
  onRetry,
}: {
  label: string;
  items: SearchItem[];
  required?: boolean;
  onSelect: (item: SearchItem) => void;
  onBlur: () => void;
} & RemoteSearchProps) {
  const { formItemId, formMessageId, error } = useFormField();

  return (
    <SearchDropdown
      id={formItemId}
      data={items}
      label={label}
      setSelected={onSelect}
      onQueryChange={onQueryChange}
      filter={filter}
      status={status}
      onRetry={onRetry}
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
  onQueryChange,
  filter,
  status,
  onRetry,
}: Omit<BaseFieldProps<TInput, TOutput, TName>, "description"> & {
  items: SearchItem[];
} & RemoteSearchProps) {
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
            onQueryChange={onQueryChange}
            filter={filter}
            status={status}
            onRetry={onRetry}
          />
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
