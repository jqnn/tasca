import { z } from "zod";
import { TRPCError } from "@trpc/server";
import type { db as appDb } from "~/server/db";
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
  directorySyncProgress,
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

/**
 * The last sync and the number of directories, without the results of
 * directories that were deleted since: nobody could act on those.
 */
async function directorySyncState(db: typeof appDb) {
  const [lastSync, directories] = await Promise.all([
    getLastDirectorySync(db),
    db.authMethod.findMany({
      where: { type: { in: ["LDAP", "AD"] } },
      select: { id: true },
    }),
  ]);
  const ids = new Set(directories.map((directory) => directory.id));
  return {
    directories: directories.length,
    lastSync: lastSync && {
      ...lastSync,
      methods: lastSync.methods.filter((method) =>
        ids.has(method.authMethodId),
      ),
    },
  };
}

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
    const [sync, lastPrune, oldestAudit] = await Promise.all([
      directorySyncState(ctx.db),
      getLastAuditPrune(ctx.db),
      ctx.db.auditLog.findFirst({
        orderBy: { id: "asc" },
        select: { createdAt: true },
      }),
    ]);
    return {
      ...sync,
      syncRunning: isDirectorySyncRunning(),
      syncProgress: directorySyncProgress(),
      lastPrune,
      oldestAuditEntry: oldestAudit?.createdAt ?? null,
      mailConfigured: isMailConfigured(),
    };
  }),

  /** What an administrator should look at; shown in the sidebar. */
  attention: adminProcedure.query(async ({ ctx }) => {
    const { lastSync } = await directorySyncState(ctx.db);
    return {
      failedDirectories:
        lastSync?.methods.filter((method) => method.error).length ?? 0,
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

  /** Syncs all directories, or only the given one after it failed. */
  syncDirectories: adminProcedure
    .input(z.object({ authMethodId: z.number().int() }).optional())
    .mutation(async ({ ctx, input }) => {
      if (input) {
        const method = await ctx.db.authMethod.findFirst({
          where: { id: input.authMethodId, type: { in: ["LDAP", "AD"] } },
          select: { id: true },
        });
        if (!method) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Directory not found.",
          });
        }
      }
      const result = await runDirectorySync(ctx.db, {
        trigger: "manual",
        actor: actorOf(ctx),
        authMethodId: input?.authMethodId,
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
