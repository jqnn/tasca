import { TRPCError } from "@trpc/server";
import type { db as Db } from "~/server/db";
import {
  DEMO_RESTRICTED_MESSAGE,
  isDemoMode,
  PROTECTED_DEMO_USER_NAMES,
} from "./config";

export function demoRestrictedError() {
  return new TRPCError({ code: "FORBIDDEN", message: DEMO_RESTRICTED_MESSAGE });
}

/**
 * In demo mode, the shared `admin` and `demo` accounts must stay usable for
 * every visitor: they cannot be deactivated or have their role changed.
 */
export async function assertNotProtectedDemoUser(
  db: typeof Db,
  userId: number,
) {
  if (!isDemoMode()) return;

  const user = await db.user.findUnique({
    where: { id: userId },
    select: { userName: true },
  });
  if (user && PROTECTED_DEMO_USER_NAMES.includes(user.userName)) {
    throw demoRestrictedError();
  }
}

/**
 * Directory auth methods make the server connect to a host of the visitor's
 * choice on every login, which a public demo must not allow.
 */
export function assertAuthMethodAllowedInDemo(type: string) {
  if (isDemoMode() && type !== "LOCAL") {
    throw demoRestrictedError();
  }
}

/**
 * Profile pictures are uploaded content that every visitor of a public demo
 * would see, so the feature is switched off there.
 */
export function assertProfileImageAllowedInDemo() {
  if (isDemoMode()) throw demoRestrictedError();
}

/**
 * Webhooks and test e-mails make the server contact a host or address of the
 * visitor's choice, which a public demo must not allow.
 */
export function assertOutboundAllowedInDemo() {
  if (isDemoMode()) {
    throw demoRestrictedError();
  }
}
