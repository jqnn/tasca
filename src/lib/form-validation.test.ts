import type { FieldError, FieldValues, Resolver } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";
import { createFormControl } from "react-hook-form";
import { fieldwiseResolver, markSubmits } from "~/lib/form-validation";

const required = { type: "too_small", message: "required" };

/** Rejects empty `name` and `email` values, like a schema would. */
const base: Resolver<FieldValues, unknown, FieldValues> = (values) => {
  const errors = Object.fromEntries(
    ["name", "email"]
      .filter((key) => !values[key])
      .map((key) => [key, required]),
  );
  return Object.keys(errors).length > 0
    ? { values: {}, errors }
    : { values, errors: {} };
};

function validate(
  values: FieldValues,
  names: string[] | undefined,
  {
    defaults = { name: "", email: "" },
    current = {},
  }: { defaults?: FieldValues; current?: Record<string, unknown> } = {},
) {
  const resolver = fieldwiseResolver(base, {
    isSubmitting: () => false,
    getDefaults: () => defaults,
    getError: (name) => current[name] as FieldError | undefined,
  });
  return resolver(values, undefined, {
    names,
    fields: {},
    shouldUseNativeValidation: false,
  });
}

describe("fieldwiseResolver", () => {
  it("does not blame an untouched field when the user leaves it", async () => {
    const result = await validate({ name: "", email: "" }, ["name"]);
    expect(result.errors).not.toHaveProperty("name");
  });

  it("checks a changed field when the user leaves it", async () => {
    const result = await validate({ name: "", email: "" }, ["name"], {
      defaults: { name: "Old name", email: "" },
    });
    expect(result.errors).toMatchObject({ name: required });
  });

  it("keeps an error from the server until the value changes", async () => {
    const taken = { message: "already taken" };
    const result = await validate({ name: "anna", email: "a@b.c" }, ["name"], {
      current: { name: taken },
    });
    expect(result.errors).toMatchObject({ name: taken });
  });

  it("passes the values on when nothing is wrong", async () => {
    const values = { name: "anna", email: "a@b.c" };
    expect(await validate(values, ["name"])).toEqual({ values, errors: {} });
  });
});

describe("in a real form", () => {
  function createForm(defaultValues: FieldValues) {
    const submitting = { current: false };
    const form = createFormControl<FieldValues, unknown, FieldValues>({
      defaultValues,
      mode: "onBlur",
      resolver: fieldwiseResolver(base, {
        isSubmitting: () => submitting.current,
        getDefaults: () => defaultValues,
        getError: () => undefined,
      }),
    });
    for (const name of Object.keys(defaultValues)) form.register(name);
    form.handleSubmit = markSubmits(form.handleSubmit, submitting);
    return form;
  }

  it.each([
    [
      { name: "", email: "" },
      { name: required, email: required },
    ],
    // with a single field, submitting names the same fields as leaving it
    [{ name: "" }, { name: required }],
  ])("submitting checks untouched fields too: %o", async (values, expected) => {
    const form = createForm(values);
    const onValid = vi.fn();
    const onInvalid = vi.fn();
    await form.handleSubmit(onValid, onInvalid)();
    expect(onValid).not.toHaveBeenCalled();
    expect(onInvalid.mock.calls[0]?.[0]).toMatchObject(expected);
  });

  it("goes back to checking single fields after a submission", async () => {
    const form = createForm({ name: "", email: "" });
    await form.handleSubmit(vi.fn())();
    form.clearErrors();
    expect(await form.trigger("name")).toBe(true);
  });
});
