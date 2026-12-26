import { z } from "zod";
import { initialFieldValue } from "~/lib/process-fields";
import {
  SCHEDULE_FREQUENCIES,
  SCHEDULE_INTERVAL_MAX,
} from "~/lib/process-schedule";
import { AuthMethodType, FieldType, Role, SecurityType } from "@prisma/client";
import { WEBHOOK_EVENTS, webhookUrl } from "~/lib/webhooks";
import {
  isValidController,
  port,
  splitControllers,
} from "~/lib/validators/common";
import {
  API_KEY_NAME_MAX,
  CANCEL_REASON_MAX,
  DESCRIPTION_MAX,
  DISPLAY_NAME_MAX,
  DUE_AFTER_DAYS_MAX,
  EMAIL_MAX,
  FIELD_OPTION_MAX,
  FIELD_OPTIONS_MAX,
  FIELD_VALUE_MAX,
  LABEL_MAX,
  NAME_MAX,
  PASSWORD_MAX,
  PASSWORD_MIN,
  PLACEHOLDER_MAX,
  STATUS_NAME_MAX,
  STEP_DESCRIPTION_MAX,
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
  issues: z.core.$ZodIssue[],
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

/** Required email address, stored in lower case. */
export const requiredEmailSchema = z
  .string()
  .trim()
  .min(1)
  .max(EMAIL_MAX)
  .transform((value) => value.toLowerCase())
  .pipe(z.string().email());

/** A `<Select>` value that must be chosen (Radix uses `""` for "nothing"). */
const requiredSelect = z.string().min(1);

/** `"none"` (or empty) means nobody. */
const optionalUserSelect = z
  .string()
  .transform((value) =>
    value === "" || value === "none" ? null : Number(value),
  );

/** Days between the start of a process and a due date; empty for none. */
const optionalDueAfterDays = z
  .number()
  .int()
  .min(0)
  .max(DUE_AFTER_DAYS_MAX)
  .optional();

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
  /** `"none"` (or empty): start without tasks. */
  templateId: z
    .string()
    .transform((value) =>
      value === "" || value === "none" ? null : Number(value),
    ),
});

/** Create and edit form of a project task. */
export const projectTaskFormSchema = z.object({
  task: taskSchema,
  description: z.string().max(TASK_DESCRIPTION_MAX),
  statusId: requiredSelect.transform(Number),
  editorId: optionalUserSelect,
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

/** Create and edit form of a team webhook. */
export const webhookFormSchema = z.object({
  url: webhookUrl,
  events: z.array(z.enum(WEBHOOK_EVENTS)).min(1),
});

/** Copies a template into its own or another team. */
export const copyTemplateFormSchema = z.object({
  name: nameSchema,
  teamId: requiredSelect.transform(Number),
});

/** Imports a template file; the file itself is checked by the dialog. */
export const importTemplateFormSchema = z.object({
  name: nameSchema,
});

/**
 * Create and edit form of a recurring process. Selects hold strings; the
 * fields a frequency does not use are ignored and sent as `null`.
 */
export const processScheduleFormSchema = z
  .object({
    frequency: z.enum(SCHEDULE_FREQUENCIES),
    interval: z.number().int().min(1).max(SCHEDULE_INTERVAL_MAX),
    weekday: z.string(),
    dayOfMonth: z.number().int().min(1).max(31).optional(),
    month: z.string(),
    /** `YYYY-MM-DD` from the native date input. */
    startDate: requiredSelect,
    assigneeId: optionalUserSelect,
    dueAfterDays: optionalDueAfterDays,
    /** What every process starts with, one entry per field of the template. */
    values: z.array(
      z.object({
        fieldId: z.number(),
        value: z.string().max(FIELD_VALUE_MAX),
      }),
    ),
  })
  .superRefine((values, ctx) => {
    const required = (path: string) =>
      ctx.addIssue({
        // reported like an empty required field: "required"
        code: "too_small",
        minimum: 1,
        inclusive: true,
        origin: "string",
        path: [path],
      });
    const usesDay =
      values.frequency === "MONTHLY" || values.frequency === "YEARLY";
    if (values.frequency === "WEEKLY" && values.weekday === "") {
      required("weekday");
    }
    if (usesDay && values.dayOfMonth === undefined) required("dayOfMonth");
    if (values.frequency === "YEARLY" && values.month === "") required("month");
  })
  .transform((values) => ({
    frequency: values.frequency,
    interval: values.interval,
    weekday: values.frequency === "WEEKLY" ? Number(values.weekday) : null,
    dayOfMonth:
      values.frequency === "MONTHLY" || values.frequency === "YEARLY"
        ? (values.dayOfMonth ?? null)
        : null,
    month: values.frequency === "YEARLY" ? Number(values.month) : null,
    startDate: values.startDate,
    assigneeId: values.assigneeId,
    dueAfterDays: values.dueAfterDays ?? null,
    values: values.values,
  }));
export type ProcessScheduleFormInput = z.input<
  typeof processScheduleFormSchema
>;
export type ProcessScheduleFormOutput = z.output<
  typeof processScheduleFormSchema
>;

/** Splits the choices textarea into trimmed, non-empty lines. */
export function splitOptions(value: string) {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

/**
 * Create and edit form of a template step. `conditionFieldId` is `"none"`
 * for steps that always apply.
 */
export const createTemplateTaskFormSchema = z
  .object({
    task: taskSchema,
    description: z.string().trim().min(1).max(STEP_DESCRIPTION_MAX),
    conditionFieldId: z.string(),
    conditionValues: z.array(z.string()),
    assigneeId: optionalUserSelect,
    dueAfterDays: optionalDueAfterDays,
  })
  .superRefine((value, ctx) => {
    if (
      value.conditionFieldId !== "none" &&
      value.conditionValues.length === 0
    ) {
      ctx.addIssue({
        code: "too_small",
        minimum: 1,
        inclusive: true,
        origin: "array",
        path: ["conditionValues"],
      });
    }
  })
  .transform(({ conditionFieldId, conditionValues, ...rest }) => ({
    ...rest,
    dueAfterDays: rest.dueAfterDays ?? null,
    condition:
      conditionFieldId === "none"
        ? null
        : { fieldId: Number(conditionFieldId), values: conditionValues },
  }));
export type TemplateTaskFormInput = z.input<
  typeof createTemplateTaskFormSchema
>;

/** Create and edit form of a template field; choices one per line. */
export const createTemplateFieldFormSchema = z
  .object({
    label: labelSchema,
    placeHolder: placeHolderSchema.transform(emptyToNull),
    fieldType: z.nativeEnum(FieldType),
    options: z.string(),
    required: z.boolean(),
    /** Entered with the input of the field's type; empty for none. */
    defaultValue: z.string().max(FIELD_VALUE_MAX),
  })
  .superRefine((value, ctx) => {
    if (value.fieldType !== FieldType.SELECT) return;
    const options = splitOptions(value.options);
    if (options.length === 0) {
      ctx.addIssue({
        code: "too_small",
        minimum: 1,
        inclusive: true,
        origin: "string",
        path: ["options"],
      });
    } else if (options.length > FIELD_OPTIONS_MAX) {
      ctx.addIssue({
        code: "too_big",
        maximum: FIELD_OPTIONS_MAX,
        inclusive: true,
        origin: "array",
        path: ["options"],
      });
    } else if (options.some((option) => option.length > FIELD_OPTION_MAX)) {
      ctx.addIssue({
        code: "too_big",
        maximum: FIELD_OPTION_MAX,
        inclusive: true,
        origin: "string",
        path: ["options"],
      });
    } else if (new Set(options).size !== options.length) {
      ctx.addIssue({
        code: "custom",
        path: ["options"],
        params: { duplicateOptions: true },
      });
    }
  })
  .transform(({ options: lines, defaultValue, ...rest }) => {
    const options =
      rest.fieldType === FieldType.SELECT ? splitOptions(lines) : null;
    // a choice that was removed again is shown as "none", so it is saved so
    const start = initialFieldValue(
      { fieldType: rest.fieldType, options },
      defaultValue,
    );
    return { ...rest, options, defaultValue: start === "" ? null : start };
  });
export type TemplateFieldFormInput = z.input<
  typeof createTemplateFieldFormSchema
>;

export const createProcessFormSchema = z.object({
  templateId: requiredSelect.transform(Number),
  assigneeId: optionalUserSelect,
  /** `YYYY-MM-DD` from the native date input, `""` for none. */
  dueDate: z.string().transform(emptyToNull),
});

export const cancelProcessFormSchema = z.object({
  reason: z.string().trim().min(1).max(CANCEL_REASON_MAX),
});

/** Picks the new owner of a team. */
export const teamOwnerFormSchema = z.object({
  userId: requiredSelect.transform(Number),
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

/** New password an administrator gives a local user. */
export const resetPasswordFormSchema = z.object({ password: passwordSchema });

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
        code: "too_small",
        minimum: 1,
        inclusive: true,
        origin: "string",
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
