import { z } from "zod";
import { AUDIT_CATEGORY_NAMES, type AuditCategory } from "~/lib/audit";
import { id } from "./common";

/** Length of the activity chart and the "recent" figures, in days. */
export const ACTIVITY_DAYS = 30;
/** Open processes older than this are reported as stale. */
export const STALE_PROCESS_DAYS = 30;
/** Audit log entries shown at once; more are loaded on request. */
export const AUDIT_PAGE_SIZE = 25;

export const adminTeamsInput = z.object({
  includePersonal: z.boolean().default(false),
});

export const auditLogInput = z.object({
  cursor: id.nullish(),
  limit: z.number().int().min(1).max(100).default(AUDIT_PAGE_SIZE),
  category: z
    .enum(AUDIT_CATEGORY_NAMES as [AuditCategory, ...AuditCategory[]])
    .nullish(),
  search: z.string().trim().max(100).optional(),
});
