/**
 * Audit log vocabulary, shared by the server (which writes entries) and the
 * admin dashboard (which filters and labels them).
 */

/**
 * Every event the audit log knows, grouped by the categories the admin
 * dashboard filters on. Stored as plain strings so new actions need no
 * migration.
 */
export const AUDIT_CATEGORIES = {
  auth: [
    "LOGIN_SUCCEEDED",
    "LOGIN_FAILED",
    "API_KEY_CREATED",
    "API_KEY_DELETED",
  ],
  users: [
    "USER_CREATED",
    "USER_PROVISIONED",
    "USER_DEACTIVATED",
    "USER_ACTIVATED",
    // users are no longer deleted; kept for older log entries
    "USER_DELETED",
    "USER_ROLE_CHANGED",
    "USER_EMAIL_CHANGED",
    "USER_PASSWORD_CHANGED",
    "USER_PASSWORD_RESET",
    "AUTH_METHOD_CREATED",
    "AUTH_METHOD_DELETED",
  ],
  teams: [
    "TEAM_CREATED",
    "TEAM_DELETED",
    "MEMBER_INVITED",
    "INVITE_ACCEPTED",
    "INVITE_DECLINED",
    "INVITE_REVOKED",
    "MEMBER_REMOVED",
    "MEMBER_LEFT",
    "MEMBER_ROLE_CHANGED",
    "TEAM_OWNER_CHANGED",
  ],
  content: [
    "TEMPLATE_CREATED",
    "TEMPLATE_UPDATED",
    "TEMPLATE_DEACTIVATED",
    "TEMPLATE_ACTIVATED",
    // only in entries from before templates were deactivated instead
    "TEMPLATE_DELETED",
    "TEMPLATE_COPIED",
    "TEMPLATE_IMPORTED",
    "PROCESS_CREATED",
    "PROCESS_COMPLETED",
    "PROCESS_CANCELLED",
    "PROCESS_REOPENED",
    "PROCESS_SCHEDULED",
    "PROCESS_UPDATED_TO_TEMPLATE",
    "SCHEDULE_CREATED",
    "SCHEDULE_UPDATED",
    "SCHEDULE_DELETED",
    "PROJECT_CREATED",
    "PROJECT_COMPLETED",
    "PROJECT_REOPENED",
  ],
  system: [
    "SETTINGS_UPDATED",
    "DIRECTORY_SYNCED",
    "AUDIT_LOG_PRUNED",
    "SETUP_COMPLETED",
  ],
} as const;

export type AuditCategory = keyof typeof AUDIT_CATEGORIES;
export type AuditAction = (typeof AUDIT_CATEGORIES)[AuditCategory][number];

export const AUDIT_CATEGORY_NAMES = Object.keys(
  AUDIT_CATEGORIES,
) as AuditCategory[];

export function isAuditAction(value: string): value is AuditAction {
  return AUDIT_CATEGORY_NAMES.some((category) =>
    (AUDIT_CATEGORIES[category] as readonly string[]).includes(value),
  );
}

export function auditCategoryOf(action: string): AuditCategory | null {
  return (
    AUDIT_CATEGORY_NAMES.find((category) =>
      (AUDIT_CATEGORIES[category] as readonly string[]).includes(action),
    ) ?? null
  );
}
