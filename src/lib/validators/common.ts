import { z } from "zod";
import {
  AVATAR_MAX,
  DESCRIPTION_MAX,
  EMAIL_MAX,
  DISPLAY_NAME_MAX,
  DUE_AFTER_DAYS_MAX,
  FIELD_VALUE_MAX,
  INT_MAX,
  LABEL_MAX,
  NAME_MAX,
  ORDER_MAX,
  PASSWORD_MAX,
  PASSWORD_MIN,
  PLACEHOLDER_MAX,
  REORDER_MAX,
  SIGNATURE_MAX,
  STEP_DESCRIPTION_MAX,
  TASK_MAX,
  USERNAME_MAX,
  USERNAME_MIN,
  VARCHAR_MAX,
} from "./limits";

/** Database id (`Int @id @default(autoincrement())`). */
export const id = z.number().int().positive().max(INT_MAX);

/**
 * Numeric id transported as a string (legacy `userId: string` inputs that
 * carry `session.user.id`). Kept only until those inputs are removed.
 */
export const idString = z
  .string()
  .regex(/^[1-9]\d{0,9}$/, "Invalid id")
  .refine((value) => Number(value) <= INT_MAX, "Invalid id");

export const name = z.string().trim().min(1).max(NAME_MAX);

export const description = z.string().trim().max(DESCRIPTION_MAX);

export const userName = z
  .string()
  .trim()
  .min(USERNAME_MIN)
  .max(USERNAME_MAX)
  .regex(/^[A-Za-z0-9._@-]+$/, "Invalid user name");

/** Lenient user-name lookup (existing names may predate the strict rule). */
export const userNameLookup = z.string().trim().min(1).max(VARCHAR_MAX);

export const displayName = z.string().trim().max(DISPLAY_NAME_MAX);

export const password = z.string().min(PASSWORD_MIN).max(PASSWORD_MAX);

/** Email address; stored in lower case, like Better Auth does. */
export const email = z.string().trim().toLowerCase().max(EMAIL_MAX).email();

/** Profile picture: a PNG, JPEG or WebP data URL. */
export const avatarDataUrl = z
  .string()
  .max(AVATAR_MAX)
  .regex(
    /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/,
    "Profile picture must be a PNG, JPEG or WebP data URL",
  );

export const label = z.string().trim().min(1).max(LABEL_MAX);

export const placeHolder = z.string().trim().max(PLACEHOLDER_MAX);

export const task = z.string().trim().min(1).max(TASK_MAX);

/** Instructions of a template step; may have links and commands. */
export const stepDescription = z.string().trim().max(STEP_DESCRIPTION_MAX);

/** Due date of a scheduled process or a step, in days after the start. */
export const dueAfterDays = z.number().int().min(0).max(DUE_AFTER_DAYS_MAX);

export const order = z.number().int().min(0).max(ORDER_MAX);

/** Value of an instance field. Not trimmed: whitespace is user content. */
export const fieldValue = z.string().max(FIELD_VALUE_MAX);

export const signatureDataUrl = z
  .string()
  .max(SIGNATURE_MAX)
  .regex(
    /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/,
    "Signature must be a PNG data URL",
  );

export const port = z.number().int().min(1).max(65535);

const hostLabel = "[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?";
const hostPattern = new RegExp(
  `^(?:${hostLabel}(?:\\.${hostLabel})*|\\[[0-9A-Fa-f:.]+\\])(?::(\\d{1,5}))?$`,
);

/** Splits a controller list (`host[:port]`, separated by commas/whitespace). */
export function splitControllers(value: string): string[] {
  return value
    .split(/[\s,;]+/)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

export function isValidController(entry: string): boolean {
  const match = hostPattern.exec(entry);
  if (!match) return false;
  const portPart = match[1];
  if (portPart === undefined) return true;
  const value = Number(portPart);
  return value >= 1 && value <= 65535;
}

/** Non-empty list of `host[:port]` entries. */
export const controllers = z
  .string()
  .trim()
  .min(1)
  .max(VARCHAR_MAX)
  .refine((value) => {
    const entries = splitControllers(value);
    return entries.length > 0 && entries.every(isValidController);
  }, "Expected a list of host[:port] entries");

export const uidAttribute = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z][A-Za-z0-9-]*$/, "Invalid LDAP attribute name");

/** Distinguished names, bind user names, suffixes etc. */
export const ldapString = z.string().trim().max(VARCHAR_MAX);

/** Ordered list used by the drag & drop reorder mutations. */
export const reorderItems = z
  .array(z.object({ id, order: z.number().int().min(0).max(ORDER_MAX) }))
  .max(REORDER_MAX)
  .refine(
    (items) => new Set(items.map((item) => item.id)).size === items.length,
    "Duplicate ids",
  );

/** `{ id }` input used by find/delete procedures. */
export const idInput = z.object({ id });
