"use client";

import * as React from "react";
import type { FieldPath, FieldValues } from "react-hook-form";
import { TextField, type TextFieldProps } from "~/components/forms/text-field";

/**
 * Password input. Defaults to `autoComplete="new-password"` since the dialogs
 * create credentials; pass `"current-password"` for sign-in style forms.
 */
export function PasswordField<
  TInput extends FieldValues,
  TOutput,
  TName extends FieldPath<TInput>,
>({
  autoComplete = "new-password",
  ...props
}: Omit<TextFieldProps<TInput, TOutput, TName>, "type">) {
  return <TextField {...props} type="password" autoComplete={autoComplete} />;
}
