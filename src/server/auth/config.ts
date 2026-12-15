import "server-only";

import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { env } from "~/env";
import { db } from "~/server/db";

import { credentialsPlugin } from "./credentials-plugin";
import { describeError } from "./credentials";
import { AUTH_BASE_PATH } from "./handler";

/** Sessions end 12 hours after the last refresh (see `updateAge`). */
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 12;

/** Configured public URL; without one, Better Auth derives it per request. */
export const AUTH_BASE_URL = env.AUTH_URL ?? env.NEXTAUTH_URL;

export const betterAuthServer = betterAuth({
  appName: "tasca",
  secret: env.AUTH_SECRET,
  baseURL: AUTH_BASE_URL,
  basePath: AUTH_BASE_PATH,
  database: prismaAdapter(db, { provider: "mysql" }),
  /**
   * tasca's `User` table carries all of Better Auth's user columns; its `name`
   * is the user name. Better Auth reads users but never creates them: admins,
   * the setup page and LDAP/AD provisioning do. Passwords stay on `User` (local or
   * directory sign-in, see `signInWithCredentials`), so there are no account
   * or verification tables, and `authMethodId` has no default. Both would
   * fail Better Auth's schema check, hence `validateSchema: false` below.
   */
  user: {
    modelName: "user",
    fields: { name: "userName" },
    additionalFields: {
      displayName: { type: "string", required: false, input: false },
      active: { type: "boolean", required: false, input: false },
    },
  },
  session: {
    modelName: "session",
    expiresIn: SESSION_MAX_AGE_SECONDS,
    // sliding: refreshed (via the client's session check) at most hourly
    updateAge: 60 * 60,
  },
  emailAndPassword: { enabled: false },
  plugins: [credentialsPlugin()],
  // Failed logins are limited per user name and IP in `signInWithCredentials`.
  // Better Auth's per-IP limiter would throttle offices behind one NAT address.
  rateLimit: { enabled: false },
  telemetry: { enabled: false },
  advanced: {
    cookiePrefix: "tasca",
    // Without AUTH_URL, the route handler adds `Secure` per request (see
    // `createAuthRouteHandler`), so tasca also works over plain HTTP.
    useSecureCookies: AUTH_BASE_URL?.startsWith("https://") ?? false,
    trustedProxyHeaders: env.AUTH_TRUST_HOST,
    database: {
      generateId: "serial",
      validateSchema: false,
    },
  },
  logger: {
    log(level, message, ...args) {
      // Debug output may contain tokens; never log it.
      if (level === "debug" || level === "info") return;
      // AUTH_URL is optional (see README); the URL then comes from the request
      if (message.includes("Base URL is not set")) return;
      // only errors and plain strings: other arguments may hold session data
      const details = args
        .filter((arg) => arg instanceof Error || typeof arg === "string")
        .map((arg) => describeError(arg))
        .join(" ");
      const line = `[auth][${level}] ${message}${details ? ` ${details}` : ""}`;
      if (level === "error") console.error(line);
      else console.warn(line);
    },
  },
});
