import type {
  FieldError,
  FieldErrors,
  FieldValues,
  Resolver,
  UseFormHandleSubmit,
} from "react-hook-form";
import { get } from "react-hook-form";

function sameValue(a: unknown, b: unknown) {
  return Object.is(a, b) || JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Makes `handleSubmit` say when it starts checking the form. The check begins
 * synchronously, so the flag is only up while the resolver is being called.
 */
export function markSubmits<TInput extends FieldValues, TOutput>(
  handleSubmit: UseFormHandleSubmit<TInput, TOutput>,
  submitting: { current: boolean },
): UseFormHandleSubmit<TInput, TOutput> {
  return (onValid, onInvalid) => {
    const submit = handleSubmit(onValid, onInvalid);
    return (event) => {
      submitting.current = true;
      try {
        return submit(event);
      } finally {
        submitting.current = false;
      }
    };
  };
}

/**
 * Adapts a form resolver to checking single fields when the user leaves them:
 *
 * - An unchanged field does not turn red. Somebody who tabs past an empty
 *   required field, or closes the dialog, has not made a mistake yet.
 * - An error set by hand (`form.setError(field, { message })`, e.g. "name
 *   already taken") stays; the schema does not know about it. It carries no
 *   `type`, unlike the schema's own errors.
 *
 * Submitting still checks everything. react-hook-form passes the names of all
 * fields then, so only `isSubmitting` tells it apart from leaving a field.
 */
export function fieldwiseResolver<TInput extends FieldValues, TOutput>(
  resolver: Resolver<TInput, unknown, TOutput>,
  {
    isSubmitting,
    getDefaults,
    getError,
  }: {
    isSubmitting: () => boolean;
    getDefaults: () => unknown;
    getError: (name: string) => Partial<FieldError> | undefined;
  },
): Resolver<TInput, unknown, TOutput> {
  return async (values, context, options) => {
    // read before the first `await`: this is what the check was started for
    const everything = isSubmitting();
    const result = await resolver(values, context, options);
    const names = options.names;
    if (everything || !names || names.length === 0) return result;

    const defaults = getDefaults();
    const errors = { ...result.errors } as Record<string, unknown>;
    for (const name of names) {
      const current = getError(name);
      if (current && !current.type) {
        errors[name] = current;
      } else if (sameValue(get(values, name), get(defaults, name) as unknown)) {
        delete errors[name];
      }
    }
    if (Object.keys(errors).length === 0)
      return result.errors
        ? { values: result.values as TOutput, errors: {} }
        : result;
    return { values: {}, errors: errors as FieldErrors<TInput> };
  };
}
