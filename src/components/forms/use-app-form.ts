"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import {
  type DefaultValues,
  type FieldPath,
  type FieldValues,
  useForm,
  type UseFormReturn,
} from "react-hook-form";
import type { z } from "zod";
import { createZodErrorMap } from "~/components/forms/error-map";
import { fieldwiseResolver, markSubmits } from "~/lib/form-validation";

/**
 * `useForm` with zod validation, translated messages and one set of manners
 * for every form:
 * - nothing turns red while the user is still typing or has typed nothing
 * - a changed field is checked when the user leaves it
 * - an error disappears as soon as the value is right again; one from the
 *   server ("name already taken") as soon as the value changes
 */
export function useAppForm<TInput extends FieldValues, TOutput>({
  schema,
  defaultValues,
}: {
  schema: z.ZodType<TOutput, TInput>;
  defaultValues: DefaultValues<TInput>;
}): UseFormReturn<TInput, unknown, TOutput> {
  const t = useTranslations();
  const errorMap = React.useMemo(() => createZodErrorMap(t), [t]);
  const defaultsRef = React.useRef<unknown>(defaultValues);

  const submittingRef = React.useRef(false);
  const formRef = React.useRef<UseFormReturn<TInput, unknown, TOutput> | null>(
    null,
  );

  const resolver = React.useMemo(
    () =>
      fieldwiseResolver<TInput, TOutput>(
        zodResolver(schema, { error: errorMap }),
        {
          isSubmitting: () => submittingRef.current,
          getDefaults: () => defaultsRef.current,
          getError: (name) =>
            formRef.current?.getFieldState(name as FieldPath<TInput>).error,
        },
      ),
    [schema, errorMap],
  );

  const form = useForm<TInput, unknown, TOutput>({
    resolver,
    defaultValues,
    mode: "onBlur",
    reValidateMode: "onBlur",
  });

  // `reset(values)` replaces the defaults
  const currentDefaults = form.formState.defaultValues;
  React.useEffect(() => {
    defaultsRef.current = currentDefaults;
  }, [currentDefaults]);

  // the form object stays the same between renders, so this happens once
  if (formRef.current !== form) {
    form.handleSubmit = markSubmits(form.handleSubmit, submittingRef);
    formRef.current = form;
  }

  const { watch, trigger, getFieldState, clearErrors } = form;
  React.useEffect(() => {
    const subscription = watch((_values, { name, type }) => {
      if (type !== "change" || !name) return;
      const { error } = getFieldState(name);
      if (!error) return;
      // set by hand: only holds for the value it was set for
      if (!error.type) clearErrors(name);
      void trigger(name);
    });
    return () => subscription.unsubscribe();
  }, [watch, trigger, getFieldState, clearErrors]);

  return form;
}
