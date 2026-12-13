import "server-only";

import { z } from "zod";
import { db } from "~/server/db";
import { authenticateDirectory } from "~/server/auth/directory";
import {
  hashPassword,
  verifyDummyPassword,
  verifyPassword,
} from "~/server/auth/password";
import {
  getClientIp,
  isLoginRateLimited,
  loginRateLimitKey,
  recordFailedLogin,
  resetFailedLogins,
} from "~/server/auth/rate-limit";
import { audit } from "~/server/audit";
import { getSettings } from "~/server/settings";
import {
  availableEmail,
  createUserRecord,
  syncDirectoryEmail,
} from "~/server/users";
import { isUniqueViolation } from "~/server/api/prisma-errors";
import { userName as userNameSchema } from "~/lib/validators";
import { DISPLAY_NAME_MAX } from "~/lib/validators/limits";

export const credentialsSchema = z.object({
  username: z.string().min(1).max(255),
  password: z.string().min(1).max(1024),
});

export function describeError(error: unknown): string {
  if (error instanceof Error) {
    const cause =
      error.cause instanceof Error
        ? ` (cause: ${error.cause.name}: ${error.cause.message})`
        : "";
    return `${error.name}: ${error.message}${cause}`;
  }
  return String(error);
}

export type AuthenticatedUser = {
  id: number;
  userName: string;
  displayName: string | null;
};

/**
 * Creates the account of a user who signs in for the first time with valid
 * LDAP/AD credentials, if the `directoryAutoProvision` setting allows it.
 * Tries the directories in id order; returns null if none accepts them.
 */
async function provisionDirectoryUser(
  userName: string,
  password: string,
): Promise<AuthenticatedUser | null> {
  const settings = await getSettings(db);
  if (!settings.directoryAutoProvision) return null;
  if (!userNameSchema.safeParse(userName).success) return null;

  const methods = await db.authMethod.findMany({
    where: { type: { in: ["LDAP", "AD"] } },
    omit: { password: false },
    orderBy: { id: "asc" },
  });

  for (const method of methods) {
    const profile = await authenticateDirectory(method, userName, password);
    if (!profile) continue;

    const email = await availableEmail(db, profile.email);
    try {
      const user = await db.$transaction((tx) =>
        createUserRecord(
          tx,
          {
            userName,
            displayName:
              profile.displayName?.slice(0, DISPLAY_NAME_MAX) ?? null,
            role: settings.defaultRole,
            authMethodId: method.id,
            password: null,
            email,
          },
          { personalTeam: settings.personalTeamOnCreate },
        ),
      );
      await audit(db, {
        action: "USER_PROVISIONED",
        actor: { id: user.id, name: user.userName },
        target: { id: user.id, name: user.userName },
        details: { authMethod: method.description, role: user.role },
      });
      return {
        id: user.id,
        userName: user.userName,
        displayName: user.displayName,
      };
    } catch (error) {
      // created concurrently (e.g. a double submit): treat as a normal login
      if (isUniqueViolation(error))
        return verifyCredentials(userName, password);
      throw error;
    }
  }
  return null;
}

/** Returns the user if the credentials are valid, otherwise null. */
async function verifyCredentials(
  userName: string,
  password: string,
): Promise<AuthenticatedUser | null> {
  const user = await db.user.findFirst({
    where: { userName },
    omit: { password: false },
  });

  if (!user) {
    const provisioned = await provisionDirectoryUser(userName, password);
    if (provisioned) return provisioned;
    await verifyDummyPassword(password);
    return null;
  }

  // Deactivated users cannot sign in. Hash anyway, so the response time does
  // not tell whether an account is deactivated.
  if (!user.active) {
    await verifyDummyPassword(password);
    return null;
  }

  const authMethod = await db.authMethod.findFirst({
    where: { id: user.authMethodId },
    omit: { password: false },
  });
  if (!authMethod) return null;

  let valid = false;
  switch (authMethod.type) {
    case "LDAP":
    case "AD": {
      const profile = await authenticateDirectory(
        authMethod,
        userName,
        password,
      );
      valid = profile != null;
      // keep the address current between directory syncs
      if (profile) {
        try {
          await syncDirectoryEmail(db, user, profile.email);
        } catch (error) {
          console.error(
            `[auth] Could not update the email address of user ${user.id}: ${describeError(error)}`,
          );
        }
      }
      break;
    }
    case "LOCAL": {
      if (!user.password) {
        await verifyDummyPassword(password);
        return null;
      }
      const result = await verifyPassword(user.password, password);
      valid = result.valid;
      if (result.valid && result.needsRehash) {
        try {
          await db.user.update({
            where: { id: user.id },
            data: { password: await hashPassword(password) },
          });
        } catch (error) {
          console.error(
            `[auth] Could not upgrade legacy password hash for user ${user.id}: ${describeError(error)}`,
          );
        }
      }
      break;
    }
  }

  return valid
    ? { id: user.id, userName: user.userName, displayName: user.displayName }
    : null;
}

/**
 * Checks a sign-in attempt: rate limit, credentials (local, LDAP or AD, with
 * auto-provisioning) and audit log. Returns the user, or null when the
 * attempt is rejected. Never reveals why.
 */
export async function signInWithCredentials(
  credentials: unknown,
  request: Request | undefined,
): Promise<AuthenticatedUser | null> {
  const parsed = credentialsSchema.safeParse(credentials);
  if (!parsed.success) return null;

  const { username: userName, password } = parsed.data;
  const rateLimitKey = loginRateLimitKey(userName, getClientIp(request));
  if (isLoginRateLimited(rateLimitKey)) {
    console.warn("[auth] Login rate limit exceeded.");
    return null;
  }

  const user = await verifyCredentials(userName, password);
  if (!user) {
    recordFailedLogin(rateLimitKey);
    // Only the attempted user name is kept, never the password.
    await audit(db, {
      action: "LOGIN_FAILED",
      actor: { id: null, name: userName },
    });
    return null;
  }
  resetFailedLogins(rateLimitKey);
  await audit(db, {
    action: "LOGIN_SUCCEEDED",
    actor: { id: user.id, name: user.userName },
  });
  return user;
}
