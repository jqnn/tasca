import { describe, expect, it } from "vitest";
import { zodResolver } from "@hookform/resolvers/zod";
import type { FieldErrors, FieldValues } from "react-hook-form";
import { z } from "zod";
import { createZodErrorMap } from "~/components/forms/error-map";
import {
  createAuthMethodFormSchema,
  createTeamFormSchema,
  createTemplateFormSchema,
  createUserFormSchema,
  inviteTeamMemberFormSchema,
  userEmailFormSchema,
  userNameSchema,
} from "~/components/forms/schemas";
import { port } from "~/lib/validators/common";
import type { Translator } from "~/lib/i18n";

/** Returns the message key, plus its parameters when there are any. */
const t = ((key: string, params?: Record<string, unknown>) =>
  params ? `${key} ${JSON.stringify(params)}` : key) as unknown as Translator;

const errorMap = createZodErrorMap(t);

/** Validates like a form dialog does and returns `{ field: message }`. */
async function messages(
  schema: z.ZodType<unknown, FieldValues>,
  values: FieldValues,
) {
  const result = await zodResolver(schema, { error: errorMap })(
    values,
    undefined,
    {
      fields: {},
      shouldUseNativeValidation: false,
    },
  );
  const errors = result.errors as FieldErrors;
  return Object.fromEntries(
    Object.entries(errors).map(([field, error]) => [field, error?.message]),
  );
}

describe("createZodErrorMap", () => {
  it("reports empty and too long strings", async () => {
    expect(
      await messages(createTeamFormSchema, { name: "", description: "" }),
    ).toEqual({ name: "forms.validation.required" });
    expect(
      await messages(createTeamFormSchema, {
        name: "x".repeat(101),
        description: "",
      }),
    ).toEqual({ name: 'forms.validation.tooLong {"max":100}' });
  });

  it("reports too short strings and format errors", async () => {
    const schema = (value: string) =>
      messages(
        createUserFormSchema(() => false),
        {
          userName: value,
          displayName: "Ada",
          role: "USER",
          authMethod: "1",
          password: "",
          email: "",
        },
      );
    expect(await schema("ab")).toEqual({
      userName: 'forms.validation.tooShort {"min":3}',
    });
    expect(await schema("a b c")).toEqual({
      userName: "forms.validation.invalidFormat",
    });
    expect(userNameSchema.safeParse("ada").success).toBe(true);
  });

  it("reports missing values and numbers", async () => {
    expect(await messages(inviteTeamMemberFormSchema, {})).toEqual({
      userId: "forms.validation.required",
    });
    expect(await messages(inviteTeamMemberFormSchema, { userId: 1.5 })).toEqual(
      { userId: "forms.validation.notAnInteger" },
    );
    expect(await messages(inviteTeamMemberFormSchema, { userId: NaN })).toEqual(
      { userId: "forms.validation.notANumber" },
    );
    expect(await messages(inviteTeamMemberFormSchema, { userId: "7" })).toEqual(
      { userId: "forms.validation.notANumber" },
    );
    expect(await messages(inviteTeamMemberFormSchema, { userId: 0 })).toEqual({
      userId: 'forms.validation.tooSmall {"min":0}',
    });
  });

  it("reports numbers out of range", async () => {
    const portForm = (value: number) =>
      messages(z.object({ port }), { port: value });
    expect(await portForm(0)).toEqual({
      port: 'forms.validation.tooSmall {"min":1}',
    });
    expect(await portForm(70000)).toEqual({
      port: 'forms.validation.tooBig {"max":65535}',
    });
    expect(port.safeParse(389).success).toBe(true);
  });

  it("reports invalid email addresses", async () => {
    expect(await messages(userEmailFormSchema, { email: "nope" })).toEqual({
      email: "forms.validation.invalidEmail",
    });
    expect(await messages(userEmailFormSchema, { email: "" })).toEqual({});
  });

  it("reports unselected and unknown options", async () => {
    const template = (signature: string) =>
      messages(createTemplateFormSchema, {
        name: "T",
        description: "",
        signature,
      });
    expect(await template("")).toEqual({
      signature: "forms.validation.required",
    });
    expect(await template("maybe")).toEqual({
      signature: "forms.validation.invalidOption",
    });
  });

  it("formats issues added in refinements", async () => {
    const authMethod = {
      description: "Directory",
      controllers: "dc1.example.com",
      baseDN: "dc=example,dc=com",
      accountSuffix: "",
      usersDN: "",
      uidAttribute: "",
      securityType: "NONE",
      port: 389,
      userName: "bind",
      password: "secret",
    };
    expect(
      await messages(createAuthMethodFormSchema, { ...authMethod, type: "AD" }),
    ).toEqual({ accountSuffix: "forms.validation.required" });
    expect(
      await messages(createAuthMethodFormSchema, {
        ...authMethod,
        type: "LDAP",
        usersDN: "ou=users",
        uidAttribute: "1uid",
      }),
    ).toEqual({ uidAttribute: "forms.validation.invalidFormat" });
    expect(
      await messages(createAuthMethodFormSchema, {
        ...authMethod,
        type: "AD",
        accountSuffix: "@example.com",
        controllers: "not a host!",
      }),
    ).toEqual({ controllers: "forms.validation.invalid" });
  });

  it("formats issues forwarded from a nested parse", async () => {
    expect(
      await messages(
        createUserFormSchema(() => true),
        {
          userName: "ada",
          displayName: "Ada",
          role: "USER",
          authMethod: "1",
          password: "short",
          email: "",
        },
      ),
    ).toEqual({ password: 'forms.validation.tooShort {"min":8}' });
  });
});
