/**
 * Central length/size limits for user input.
 *
 * Prisma maps `String` to `VARCHAR(191)` on MySQL, so every free-text column
 * without an explicit `@db.*` type can hold at most 191 characters. Limits for
 * such columns must not exceed {@link VARCHAR_MAX}, otherwise the database
 * rejects the write (P2000) and the client gets a 500 instead of a 400.
 */
export const VARCHAR_MAX = 191;

/** Largest value of a MySQL signed `INT` (Prisma `Int`). */
export const INT_MAX = 2_147_483_647;

export const NAME_MAX = 100;
export const DESCRIPTION_MAX = VARCHAR_MAX;
export const LABEL_MAX = 100;
export const PLACEHOLDER_MAX = 100;
export const TASK_MAX = 100;
export const FIELD_VALUE_MAX = VARCHAR_MAX;

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 64;
export const DISPLAY_NAME_MAX = 100;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 256;

/** ~2 MB; a 400px-high PNG signature is far below this. */
export const SIGNATURE_MAX = 2 * 1024 * 1024;

export const REORDER_MAX = 500;
export const ORDER_MAX = 10_000;

export const SEARCH_QUERY_MAX = 64;
export const SEARCH_TAKE_MAX = 20;
