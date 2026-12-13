"use client";

import * as React from "react";
import type { FieldPath, FieldValues } from "react-hook-form";
import { IconX } from "@tabler/icons-react";
import { useTranslations } from "next-intl";
import { Input } from "~/components/ui/input";
import { Button } from "~/components/ui/button";
import { FormControl, FormField } from "~/components/ui/form";
import { type BaseFieldProps, FieldRow } from "~/components/forms/field-row";

/** Native date picker bound to a `YYYY-MM-DD` string (`""` means no date). */
export function DateField<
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
}: BaseFieldProps<TInput, TOutput, TName>) {
  const t = useTranslations("forms.date");

  return (
    <FormField
      control={control}
      name={name}
      disabled={disabled}
      render={({ field }) => {
        const value = (field.value as string | undefined) ?? "";
        return (
          <FieldRow label={label} description={description} required={required}>
            <div className="flex gap-2">
              <FormControl>
                <Input
                  {...field}
                  value={value}
                  type="date"
                  aria-required={required ? true : undefined}
                  className="flex-1"
                />
              </FormControl>
              {!required && value !== "" && !field.disabled && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => field.onChange("")}
                  aria-label={t("clear")}
                  title={t("clear")}
                >
                  <IconX aria-hidden="true" />
                </Button>
              )}
            </div>
          </FieldRow>
        );
      }}
    />
  );
}
