import { z } from "zod";
import { AuthMethodType, FieldType, Role, SecurityType } from "@prisma/client";
import {
  isValidController,
  port,
  splitControllers,
} from "~/lib/validators/common";
import {
  API_KEY_NAME_MAX,
  DESCRIPTION_MAX,
  DISPLAY_NAME_MAX,
  EMAIL_MAX,
  LABEL_MAX,
  NAME_MAX,
  PASSWORD_MAX,
  PASSWORD_MIN,
  PLACEHOLDER_MAX,
  STATUS_NAME_MAX,
  TASK_DESCRIPTION_MAX,
  TASK_MAX,
  USERNAME_MAX,
  USERNAME_MIN,
  VARCHAR_MAX,
} from "~/lib/validators/limits";

/*
 * Client-side form schemas for the create dialogs.
 *
 * The limits come from the server-side input validators
 * (`~/lib/validators/limits`), so client and server reject the same input.
 * Error messages are intentionally omitted: they are produced (and translated)
 * by the zod error map in `./error-map.ts`, so these schemas stay locale-free.
 * The server validators carry English messages for API clients instead,
 * which is why the dialogs do not reuse them directly.
 */

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

export const nameSchema = z.string().trim().min(1).max(NAME_MAX);
export const descriptionSchema = z.string().trim().max(DESCRIPTION_MAX);
export const requiredDescriptionSchema = descriptionSchema.pipe(
  z.string().min(1),
);
export const userNameSchema = z
  .string()
  .trim()
  .min(USERNAME_MIN)
  .max(USERNAME_MAX)
  .regex(/^[A-Za-z0-9._@-]+$/);
export const passwordSchema = z.string().min(PASSWORD_MIN).max(PASSWORD_MAX);
export const labelSchema = z.string().trim().min(1).max(LABEL_MAX);
export const placeHolderSchema = z.string().trim().max(PLACEHOLDER_MAX);
export const taskSchema = z.string().trim().min(1).max(TASK_MAX);
export const portSchema = port;
export const uidAttributeSchema = z
  .string()
  .trim()
  .max(64)
  .regex(/^[A-Za-z][A-Za-z0-9-]*$/);

/** Empty input → `null` (for nullable columns). */
const emptyToNull = (value: string) => (value === "" ? null : value);
/** Empty input → `undefined` (for optional columns). */
const emptyToUndefined = (value: string) => (value === "" ? undefined : value);

/**
 * Re-reports the issues of a nested parse on `path`. The nested message is
 * dropped so the (translated) error map formats it like every other issue.
 */
function forwardIssues(
  issues: z.ZodIssue[],
  ctx: z.RefinementCtx,
  path: string,
) {
  for (const issue of issues) {
    ctx.addIssue({ ...issue, message: undefined, path: [path] });
  }
}

/** Optional email address; an empty field means "none" (null). */
export const optionalEmailSchema = z
  .string()
  .trim()
  .max(EMAIL_MAX)
  .transform((value) => (value === "" ? null : value.toLowerCase()))
  .pipe(z.string().email().nullable());

/** A `<Select>` value that must be chosen (Radix uses `""` for "nothing"). */
const requiredSelect = z.string().min(1);

// ---------------------------------------------------------------------------
// Dialog schemas
// ---------------------------------------------------------------------------

export const createTeamFormSchema = z.object({
  name: nameSchema,
  description: descriptionSchema.transform(emptyToNull),
});

export const createProjectFormSchema = z.object({
  name: nameSchema,
  description: descriptionSchema.transform(emptyToUndefined),
});

/** Create and edit form of a project task. */
export const projectTaskFormSchema = z.object({
  task: taskSchema,
  description: z.string().max(TASK_DESCRIPTION_MAX),
  statusId: requiredSelect.transform(Number),
  /** `"none"` (or empty) means unassigned. */
  editorId: z
    .string()
    .transform((value) =>
      value === "" || value === "none" ? null : Number(value),
    ),
  /** `YYYY-MM-DD` from the native date input, `""` for none. */
  dueDate: z.string().transform(emptyToNull),
});
export type ProjectTaskFormInput = z.input<typeof projectTaskFormSchema>;

export const statusNameSchema = z.string().trim().min(1).max(STATUS_NAME_MAX);

export const createTemplateFormSchema = z.object({
  name: nameSchema,
  description: descriptionSchema.transform(emptyToNull),
  signature: z.enum(["true", "false"]).transform((value) => value === "true"),
});

export const createTemplateTaskFormSchema = z.object({
  task: taskSchema,
  description: requiredDescriptionSchema,
});

export const createTemplateFieldFormSchema = z.object({
  label: labelSchema,
  placeHolder: placeHolderSchema.transform(emptyToNull),
  fieldType: z.nativeEnum(FieldType),
});

export const createProcessFormSchema = z.object({
  templateId: requiredSelect.transform(Number),
});

export const inviteTeamMemberFormSchema = z.object({
  userId: z.number().int().positive(),
});

/**
 * @param isLocalMethod tells whether the selected authentication method stores
 *   the password locally; only then is a password required.
 */
export function createUserFormSchema(isLocalMethod: (id: number) => boolean) {
  return z
    .object({
      userName: userNameSchema,
      displayName: z.string().trim().min(1).max(DISPLAY_NAME_MAX),
      role: z.nativeEnum(Role),
      authMethod: requiredSelect.transform(Number),
      password: z.string().max(PASSWORD_MAX),
      email: optionalEmailSchema,
    })
    .superRefine((value, ctx) => {
      if (!isLocalMethod(value.authMethod)) return;
      const result = passwordSchema.safeParse(value.password);
      if (!result.success) forwardIssues(result.error.issues, ctx, "password");
    })
    .transform(({ password, email, ...rest }) => ({
      ...rest,
      password: isLocalMethod(rest.authMethod) ? password : null,
      // directory users get their address from LDAP/AD
      email: isLocalMethod(rest.authMethod) ? email : null,
    }));
}

export const userEmailFormSchema = z.object({ email: optionalEmailSchema });

/** Authentication method types that can be created (LOCAL is built-in). */
export const creatableAuthMethodTypes = [
  AuthMethodType.AD,
  AuthMethodType.LDAP,
] as const;

const directoryString = z.string().trim().max(VARCHAR_MAX);

export const createAuthMethodFormSchema = z
  .object({
    type: z.enum(creatableAuthMethodTypes),
    description: nameSchema,
    controllers: directoryString
      .pipe(z.string().min(1))
      .refine((value) => splitControllers(value).every(isValidController)),
    baseDN: directoryString.pipe(z.string().min(1)),
    accountSuffix: directoryString,
    usersDN: directoryString,
    uidAttribute: z.string().trim(),
    securityType: z.nativeEnum(SecurityType),
    port: portSchema,
    userName: directoryString.pipe(z.string().min(1)),
    password: z.string().min(1).max(PASSWORD_MAX),
  })
  .superRefine((value, ctx) => {
    const require = (path: "accountSuffix" | "usersDN" | "uidAttribute") => {
      if (value[path] !== "") return;
      ctx.addIssue({
        code: z.ZodIssueCode.too_small,
        minimum: 1,
        inclusive: true,
        type: "string",
        path: [path],
      });
    };

    if (value.type === AuthMethodType.AD) {
      require("accountSuffix");
      return;
    }

    require("usersDN");
    require("uidAttribute");
    const uid = uidAttributeSchema.safeParse(value.uidAttribute);
    if (value.uidAttribute !== "" && !uid.success) {
      forwardIssues(uid.error.issues, ctx, "uidAttribute");
    }
  });

// ---------------------------------------------------------------------------
// API keys
// ---------------------------------------------------------------------------

export const API_KEY_EXPIRY_CHOICES = ["30", "90", "365", "never"] as const;

export const createApiKeyFormSchema = z.object({
  name: z.string().trim().min(1).max(API_KEY_NAME_MAX),
  expiry: z
    .enum(API_KEY_EXPIRY_CHOICES)
    .transform((value) => (value === "never" ? null : Number(value))),
});
