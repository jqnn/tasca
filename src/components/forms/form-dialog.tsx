"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2Icon } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  type DefaultValues,
  type FieldValues,
  useForm,
  type UseFormReturn,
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
import { createZodErrorMap } from "~/components/forms/error-map";
import { isDemoRestrictedError } from "~/lib/demo";
import { cn } from "~/lib/utils";

/**
 * Throw from `onSubmit` to show a specific (already translated) message as
 * the form's root error. Any other thrown error shows a generic message.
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
  schema: z.ZodType<TOutput, z.ZodTypeDef, TInput>;
  defaultValues: DefaultValues<TInput>;
  submitLabel: string;
  /**
   * Called with the parsed values. Await the mutation here: the submit button
   * shows a pending state until the promise settles. Throwing sets a root
   * error; use `form.setError(field, …)` for field-specific server errors.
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
 * zod validation, translated field errors, a root error for failed
 * submissions and a pending submit button.
 */
export function FormDialog<TInput extends FieldValues, TOutput>({
  open,
  setOpen,
  title,
  description,
  schema,
  defaultValues,
  submitLabel,
  onSubmit,
  submitDisabled = false,
  contentClassName,
  children,
}: FormDialogProps<TInput, TOutput>) {
  const t = useTranslations();
  const rootErrorId = React.useId();
  const errorMap = React.useMemo(() => createZodErrorMap(t), [t]);

  const form = useForm<TInput, unknown, TOutput>({
    resolver: zodResolver(schema, { errorMap }),
    defaultValues,
  });
  const { isSubmitting, errors } = form.formState;
  const rootError = errors.root?.message;

  const handleSubmit = form.handleSubmit(async (values) => {
    try {
      await onSubmit(values, form);
    } catch (error) {
      form.setError("root", {
        message:
          error instanceof FormSubmitError
            ? error.message
            : isDemoRestrictedError(error)
              ? t("demo.restricted")
              : t("errors.unexpected.message"),
      });
    }
  });

  const handleOpenChange = (next: boolean) => {
    if (!next && isSubmitting) return;
    if (!next) form.reset();
    setOpen(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className={cn("sm:max-w-[425px]", contentClassName)}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>

        <Form {...form}>
          <form
            noValidate
            aria-busy={isSubmitting}
            aria-describedby={rootError ? rootErrorId : undefined}
            onSubmit={(event) => void handleSubmit(event)}
          >
            <div className="grid w-full gap-4 py-4">{children(form)}</div>

            <p
              id={rootErrorId}
              role="alert"
              className="text-destructive pb-4 text-sm empty:hidden"
            >
              {rootError}
            </p>

            <DialogFooter>
              <Button type="submit" disabled={isSubmitting || submitDisabled}>
                {isSubmitting && (
                  <Loader2Icon className="animate-spin" aria-hidden="true" />
                )}
                {isSubmitting ? t("forms.submitting") : submitLabel}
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
