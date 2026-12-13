import { z } from "zod";
import { id } from "./common";
import { API_KEY_EXPIRY_MAX_DAYS, API_KEY_NAME_MAX } from "./limits";

export const apiKeyName = z.string().trim().min(1).max(API_KEY_NAME_MAX);

/** Lifetimes offered in the UI; the API accepts any value in range. */
export const API_KEY_EXPIRY_OPTIONS = [30, 90, 365] as const;

export const createApiKeyInput = z.object({
  name: apiKeyName,
  /** Days until the key stops working; `null` = never expires. */
  expiresInDays: z
    .number()
    .int()
    .min(1)
    .max(API_KEY_EXPIRY_MAX_DAYS)
    .nullable(),
});
export type CreateApiKeyInput = z.infer<typeof createApiKeyInput>;

export const deleteApiKeyInput = z.object({ id });
