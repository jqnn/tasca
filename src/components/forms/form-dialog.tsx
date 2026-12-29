"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type {
  DefaultValues,
  FieldValues,
  UseFormReturn,
} from "react-hook-form";
import type { z } from "zod";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Form } from "~/components/ui/form";
import {
  FormError,
  type SubmitError,
  submitErrorOf,
} from "~/components/forms/form-error";
import { useAppForm } from "~/components/forms/use-app-form";
import { cn } from "~/lib/utils";

/**
 * Throw from `onSubmit` to show a specific (already translated) message as
 * the form's error. Any other thrown error is explained by its cause.
 */
export class FormSubmitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FormSubmitError";
  }
}

export type FormDialogForm<TInput extends FieldValues, TOutput> = UseFormReturn<
  TInput,
  unknown,
  TOutput
>;

export interface FormDialogProps<TInput extends FieldValues, TOutput> {
  open: boolean;
  setOpen: (open: boolean) => void;
  title: string;
  description?: string;
  /** Zod schema that validates the raw field values and produces `TOutput`. */
  schema: z.ZodType<TOutput, TInput>;
  defaultValues: DefaultValues<TInput>;
  submitLabel: string;
  /** `destructive` for what is not simply undone. */
  submitVariant?: "default" | "destructive";
  /**
   * Called with the parsed values. Await the mutation here: the submit button
   * shows a pending state until the promise settles. Throwing shows
   * an error above the fields; use `form.setError(field, …)` for field-specific server errors.
   */
  onSubmit: (
    values: TOutput,
    form: FormDialogForm<TInput, TOutput>,
  ) => Promise<void> | void;
  /** Disables the submit button, e.g. while required options are loading. */
  submitDisabled?: boolean;
  /** Extra classes of the dialog, e.g. a wider `sm:max-w-lg`. */
  contentClassName?: string;
  children: (form: FormDialogForm<TInput, TOutput>) => React.ReactNode;
}

/**
 * Generic create/edit dialog: shadcn `Dialog` + `Form` (react-hook-form) with
 * zod validation, translated field errors, an error box for failed submissions
 * and a pending submit button. What the user typed stays when saving fails.
 */
export function FormDialog<TInput extends FieldValues, TOutput>({
  open,
  setOpen,
  title,
  description,
  schema,
  defaultValues,
  submitLabel,
  submitVariant = "default",
  onSubmit,
  submitDisabled = false,
  contentClassName,
  children,
}: FormDialogProps<TInput, TOutput>) {
  const t = useTranslations();
  const errorId = React.useId();
  const [submitError, setSubmitError] = React.useState<SubmitError | null>(
    null,
  );

  const form = useAppForm<TInput, TOutput>({ schema, defaultValues });
  const { isSubmitting } = form.formState;

  const handleSubmit = form.handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      await onSubmit(values, form);
    } catch (error) {
      setSubmitError(
        error instanceof FormSubmitError
          ? { message: error.message, id: null }
          : submitErrorOf(t, error),
      );
    }
  });

  const handleOpenChange = (next: boolean) => {
    if (!next && isSubmitting) return;
    if (!next) {
      form.reset();
      setSubmitError(null);
    }
    setOpen(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className={cn(
          "max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-[425px]",
          contentClassName,
        )}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>

        <Form {...form}>
          <form
            noValidate
            aria-busy={isSubmitting}
            aria-describedby={submitError ? errorId : undefined}
            onSubmit={(event) => void handleSubmit(event)}
          >
            <FormError id={errorId} error={submitError} className="pt-4" />
            <div className="grid w-full gap-4 py-4">{children(form)}</div>

            <DialogFooter>
              <Button
                type="submit"
                variant={submitVariant}
                loading={isSubmitting}
                disabled={submitDisabled}
              >
                {submitLabel}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Shared success handling of the create dialogs: hand the created entity to
 * `onCreate` and close, or reload the page when no callback was given.
 */
export function completeCreate<T>(
  data: T,
  setOpen: (open: boolean) => void,
  onCreate?: ((data: T) => void | null) | null,
) {
  if (!onCreate) {
    window.location.reload();
    return;
  }

  onCreate(data);
  setOpen(false);
}
