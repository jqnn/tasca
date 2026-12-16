import { TRPCError } from "@trpc/server";
import { adminProcedure, createTRPCRouter } from "~/server/api/trpc";
import { DEMO_LOCKED_SETTING_KEYS, settingsSchema } from "~/lib/settings";
import { actorOf, audit } from "~/server/audit";
import {
  getLastAuditPrune,
  getLastDirectorySync,
  getSettings,
  updateSettings,
} from "~/server/settings";
import {
  isDirectorySyncRunning,
  runDirectorySync,
} from "~/server/directory-sync";
import { pruneAuditLog } from "~/server/maintenance";
import { isDemoMode } from "~/server/demo/config";
import {
  assertOutboundAllowedInDemo,
  demoRestrictedError,
} from "~/server/demo/guard";
import { invalidateRateLimits } from "~/server/rate-limit";
import { isMailConfigured } from "~/server/mail";
import { sendTestMail } from "~/server/notifications";

export const settingsRouter = createTRPCRouter({
  get: adminProcedure.query(({ ctx }) => getSettings(ctx.db)),

  update: adminProcedure
    .input(settingsSchema)
    .mutation(async ({ ctx, input }) => {
      if (isDemoMode()) {
        // the rate limits protect the public demo from its own visitors
        const current = await getSettings(ctx.db);
        if (
          DEMO_LOCKED_SETTING_KEYS.some((key) => current[key] !== input[key])
        ) {
          throw demoRestrictedError();
        }
      }

      const { settings, changed } = await updateSettings(ctx.db, input);
      if (changed.length > 0) {
        invalidateRateLimits();
        await audit(ctx.db, {
          action: "SETTINGS_UPDATED",
          actor: actorOf(ctx),
          details: { changes: changed },
        });
      }
      return settings;
    }),

  /** State of the directory sync and the audit log cleanup. */
  status: adminProcedure.query(async ({ ctx }) => {
    const [lastSync, lastPrune, directories, oldestAudit] = await Promise.all([
      getLastDirectorySync(ctx.db),
      getLastAuditPrune(ctx.db),
      ctx.db.authMethod.count({ where: { type: { in: ["LDAP", "AD"] } } }),
      ctx.db.auditLog.findFirst({
        orderBy: { id: "asc" },
        select: { createdAt: true },
      }),
    ]);
    return {
      directories,
      syncRunning: isDirectorySyncRunning(),
      lastSync,
      lastPrune,
      oldestAuditEntry: oldestAudit?.createdAt ?? null,
      mailConfigured: isMailConfigured(),
    };
  }),

  /** Sends a test e-mail to the administrator's own address. */
  sendTestMail: adminProcedure.mutation(async ({ ctx }) => {
    assertOutboundAllowedInDemo();
    if (!isMailConfigured()) {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: "No SMTP server is configured.",
      });
    }
    const user = await ctx.db.user.findUnique({
      where: { id: ctx.user.id },
      select: { email: true, locale: true },
    });
    if (!user?.email) {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: "Your account has no e-mail address.",
      });
    }
    try {
      await sendTestMail(user.email, user.locale);
    } catch (error) {
      throw new TRPCError({
        code: "BAD_GATEWAY",
        message: error instanceof Error ? error.message : String(error),
      });
    }
    return { to: user.email };
  }),

  syncDirectories: adminProcedure.mutation(async ({ ctx }) => {
    const result = await runDirectorySync(ctx.db, {
      trigger: "manual",
      actor: actorOf(ctx),
    });
    if (!result) {
      throw new TRPCError({
        code: "CONFLICT",
        message: "A directory sync is already running.",
      });
    }
    return result;
  }),

  /** Applies the audit log retention now instead of waiting for the schedule. */
  pruneAuditLog: adminProcedure.mutation(async ({ ctx }) => {
    const settings = await getSettings(ctx.db);
    return {
      deleted: await pruneAuditLog(ctx.db, settings.auditRetentionDays),
    };
  }),
});
