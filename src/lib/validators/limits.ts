/**
 * Central length/size limits for user input.
 *
 * Prisma maps `String` to `VARCHAR(191)` on MySQL, so every free-text column
 * without an explicit `@db.*` type can hold at most 191 characters. Limits for
 * such columns must not exceed {@link VARCHAR_MAX}, otherwise the database
 * rejects the write (P2000) and the client gets a 500 instead of a 400.
 *
 * Descriptions and field values are `@db.Text` columns (65,535 bytes, i.e. at
 * least 16,383 characters in utf8mb4); their limits must stay below
 * {@link TEXT_MAX}.
 */
export const VARCHAR_MAX = 191;

/** Characters that always fit into a MySQL `TEXT` column with utf8mb4. */
export const TEXT_MAX = 16_383;

/** Largest value of a MySQL signed `INT` (Prisma `Int`). */
export const INT_MAX = 2_147_483_647;

export const NAME_MAX = 100;
export const DESCRIPTION_MAX = 2_000;
export const LABEL_MAX = 100;
export const PLACEHOLDER_MAX = 100;
export const TASK_MAX = 100;
/** Multi-line description of a project task (`@db.Text`). */
export const TASK_DESCRIPTION_MAX = 10_000;
export const STATUS_NAME_MAX = 40;
export const FIELD_VALUE_MAX = 10_000;
/** Longest single time entry: one full day. */
export const TIME_ENTRY_MINUTES_MAX = 24 * 60;
/** `TimeEntry.note` is a `VARCHAR(191)`. */
export const TIME_ENTRY_NOTE_MAX = VARCHAR_MAX;

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 64;
export const DISPLAY_NAME_MAX = 100;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 256;
/** `User.email` is a unique `VARCHAR(191)`. */
export const EMAIL_MAX = VARCHAR_MAX;

/**
 * Profile picture data URL (`MEDIUMTEXT`). The browser scales pictures down
 * to 256×256 before uploading (see `~/lib/avatar`), which stays far below.
 */
export const AVATAR_MAX = 256 * 1024;

/** ~2 MB; a 400px-high PNG signature is far below this. */
export const SIGNATURE_MAX = 2 * 1024 * 1024;

export const REORDER_MAX = 500;
export const ORDER_MAX = 10_000;

export const SEARCH_QUERY_MAX = 64;
/** Shortest query of the global search. */
export const SEARCH_QUERY_MIN = 2;
export const SEARCH_TAKE_MAX = 20;

export const API_KEY_NAME_MAX = 100;
/** Active and expired keys a single user may hold. */
export const API_KEYS_PER_USER_MAX = 25;
export const API_KEY_EXPIRY_MAX_DAYS = 3650;

/** Schedules (recurring processes) a template may have. */
export const SCHEDULES_PER_TEMPLATE_MAX = 20;

/** Choices of a SELECT field. */
export const FIELD_OPTIONS_MAX = 50;
export const FIELD_OPTION_MAX = 100;
/** Instructions of a step (`@db.Text`), with links and commands. */
export const STEP_DESCRIPTION_MAX = 10_000;
/** Note on a process step (`@db.Text`). */
export const STEP_NOTE_MAX = 2_000;
/** Why a process was cancelled (`@db.Text`). */
export const CANCEL_REASON_MAX = 1_000;
/** Processes the CSV export of the process list holds at most. */
export const PROCESS_EXPORT_MAX = 5_000;
/** Due date of scheduled processes and of steps, in days after the start. */
export const DUE_AFTER_DAYS_MAX = 365;
/** Comment on a project task (`@db.Text`). */
export const COMMENT_MAX = 5_000;
/** Longest period of a time report, in days. */
export const TIME_REPORT_MAX_DAYS = 366;
/** Time entries the CSV export of a time report holds at most. */
export const TIME_REPORT_ENTRIES_MAX = 10_000;
/** Time entries a time report shows at once; more are loaded on request. */
export const TIME_REPORT_PAGE_SIZE = 100;

/** Fields, and steps, of an imported template. */
export const TEMPLATE_ITEMS_MAX = 200;
