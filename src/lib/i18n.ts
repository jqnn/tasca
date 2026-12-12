import type { useTranslations } from "next-intl";

/**
 * The root-scoped, fully typed translator returned by `useTranslations()` and
 * `getTranslations()`. Message keys are checked against `src/messages/en-US`.
 */
export type Translator = ReturnType<typeof useTranslations<never>>;

/** Every valid root-level message key, e.g. `"common.roles.owner"`. */
export type MessageKey = Parameters<Translator>[0];

/**
 * Narrow escape hatch for keys that are only known at runtime (e.g. built from
 * an enum value or passed in as a prop). Prefer literal keys wherever possible.
 */
export function messageKey(key: string): MessageKey {
  return key as MessageKey;
}
