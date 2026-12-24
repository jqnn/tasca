/**
 * Instance-wide settings, shared by the server (which stores and applies
 * them) and the admin settings page. Client-safe: zod and Prisma enums only.
 */
import { z } from "zod";
import { Role } from "@prisma/client";

export const DIRECTORY_SYNC_INTERVAL_MIN_HOURS = 1;
export const DIRECTORY_SYNC_INTERVAL_MAX_HOURS = 168;
export const AUDIT_RETENTION_MAX_DAYS = 3650;
export const RATE_LIMIT_MAX_PER_MINUTE = 100_000;
/**
 * Lowest website limit besides 0 (off): a lower value would keep the
 * administrators themselves from using the website, including this setting.
 */
export const WEB_RATE_LIMIT_MIN_PER_MINUTE = 60;

/** Requests per minute; 0 disables the limit, else at least `min`. */
function rateLimitSchema(min: number) {
  return z
    .number()
    .int()
    .min(0)
    .max(RATE_LIMIT_MAX_PER_MINUTE)
    .superRefine((value, ctx) => {
      if (value !== 0 && value < min) {
        ctx.addIssue({
          code: "too_small",
          minimum: min,
          inclusive: true,
          origin: "number",
        });
      }
    });
}

export const settingsSchema = z.object({
  /** Create a personal team ("personal area") for every new user. */
  personalTeamOnCreate: z.boolean(),
  /** Preselected role when creating a user; role of imported users. */
  defaultRole: z.nativeEnum(Role),
  /** Lowest global role that may create teams. */
  teamCreationRole: z.nativeEnum(Role),
  /** Create users on their first successful LDAP/AD login. */
  directoryAutoProvision: z.boolean(),
  /** Synchronise users with the LDAP/AD directories periodically. */
  directorySyncEnabled: z.boolean(),
  directorySyncIntervalHours: z
    .number()
    .int()
    .min(DIRECTORY_SYNC_INTERVAL_MIN_HOURS)
    .max(DIRECTORY_SYNC_INTERVAL_MAX_HOURS),
  /** Also create users that only exist in the directory (else update only). */
  directorySyncImportUsers: z.boolean(),
  /** Delete audit log entries older than this; 0 keeps them forever. */
  auditRetentionDays: z.number().int().min(0).max(AUDIT_RETENTION_MAX_DAYS),
  /** Requests per minute per signed-in user (else per IP) on the website. */
  webRateLimitPerMinute: rateLimitSchema(WEB_RATE_LIMIT_MIN_PER_MINUTE),
  /** Requests per minute per API key on the REST API. */
  apiRateLimitPerMinute: rateLimitSchema(1),
  /** E-mail users about assignments and due work (needs SMTP). */
  emailNotifications: z.boolean(),
  /** Let team administrators send their team's events to webhooks. */
  webhooksEnabled: z.boolean(),
});

export type Settings = z.infer<typeof settingsSchema>;
export type SettingKey = keyof Settings;

export const SETTING_KEYS = Object.keys(
  settingsSchema.shape,
) as readonly SettingKey[];

/**
 * Values used until an administrator changes them (= previous behaviour,
 * except for the rate limits, which are new and on by default).
 */
export const DEFAULT_SETTINGS: Settings = {
  personalTeamOnCreate: true,
  defaultRole: Role.USER,
  teamCreationRole: Role.OPERATOR,
  directoryAutoProvision: false,
  directorySyncEnabled: false,
  directorySyncIntervalHours: 24,
  directorySyncImportUsers: false,
  auditRetentionDays: 0,
  webRateLimitPerMinute: 300,
  apiRateLimitPerMinute: 120,
  emailNotifications: true,
  webhooksEnabled: true,
};

/** Settings an administrator cannot change in demo mode. */
export const DEMO_LOCKED_SETTING_KEYS: readonly SettingKey[] = [
  "webRateLimitPerMinute",
  "apiRateLimitPerMinute",
];

const ROLE_RANK: Record<Role, number> = {
  USER: 0,
  OPERATOR: 1,
  ADMINISTRATOR: 2,
};

/** Whether the global `role` is at least `minRole`. */
export function hasGlobalRole(role: Role, minRole: Role) {
  return ROLE_RANK[role] >= ROLE_RANK[minRole];
}

/** Outcome of one directory during a sync, as shown on the settings page. */
export type DirectorySyncMethodResult = {
  authMethodId: number;
  description: string;
  /** Accounts found in the directory. */
  found: number;
  created: number;
  updated: number;
  /** tasca users of this method that the directory no longer lists. */
  missing: number;
  /** Directory accounts whose user name belongs to another auth method or is invalid. */
  skipped: number;
  error: string | null;
  /** Set when this directory alone was synced again after the last full sync. */
  retriedAt?: string;
};

/** Which directory a running sync is busy with. */
export type DirectorySyncProgress = {
  /** 1-based position of the current directory. */
  current: number;
  total: number;
  description: string;
};

export type DirectorySyncResult = {
  startedAt: string;
  finishedAt: string;
  trigger: "manual" | "schedule";
  methods: DirectorySyncMethodResult[];
};
