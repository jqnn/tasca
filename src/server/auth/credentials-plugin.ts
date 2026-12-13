import type { BetterAuthPlugin } from "better-auth";
import {
  APIError,
  createAuthEndpoint,
  formCsrfMiddleware,
} from "better-auth/api";
import { deleteSessionCookie, setSessionCookie } from "better-auth/cookies";

import { SIGN_IN_PATH, SIGN_OUT_PATH } from "~/lib/auth-paths";
import { credentialsSchema, signInWithCredentials } from "./credentials";

export { SIGN_IN_PATH, SIGN_OUT_PATH };

/**
 * Sign-in and sign-out for tasca's own users.
 *
 * `POST /api/auth/sign-in/credentials` with `{ username, password }` checks
 * them against the user's auth method (local password, LDAP or Active
 * Directory) and sets the session cookie. Better Auth's email/password sign-in
 * does not fit: tasca users have no email address and the password may live
 * in a directory.
 *
 * `POST /api/auth/end-session` deletes the session and its cookie. Better
 * Auth's `/sign-out` would also look up OAuth accounts, which tasca has none
 * of (and no table for).
 */
export const credentialsPlugin = () =>
  ({
    id: "tasca-credentials",
    endpoints: {
      signInCredentials: createAuthEndpoint(
        SIGN_IN_PATH,
        {
          method: "POST",
          body: credentialsSchema,
          // rejects cross-site requests (login CSRF), as Better Auth's own sign-ins
          use: [formCsrfMiddleware],
        },
        async (ctx) => {
          const user = await signInWithCredentials(ctx.body, ctx.request);
          if (!user) {
            throw new APIError("UNAUTHORIZED", {
              code: "INVALID_CREDENTIALS",
              message: "Invalid user name or password",
            });
          }

          const adapter = ctx.context.internalAdapter;
          const session = await adapter.createSession(String(user.id));
          const sessionUser = await adapter.findUserById(String(user.id));
          if (!session || !sessionUser) {
            throw new APIError("INTERNAL_SERVER_ERROR", {
              code: "FAILED_TO_CREATE_SESSION",
              message: "Failed to create session",
            });
          }

          await setSessionCookie(ctx, { session, user: sessionUser });
          return ctx.json({ ok: true });
        },
      ),
      endSession: createAuthEndpoint(
        SIGN_OUT_PATH,
        { method: "POST" },
        async (ctx) => {
          const token = await ctx.getSignedCookie(
            ctx.context.authCookies.sessionToken.name,
            ctx.context.secret,
          );
          if (token) await ctx.context.internalAdapter.deleteSession(token);
          deleteSessionCookie(ctx);
          return ctx.json({ ok: true });
        },
      ),
    },
  }) satisfies BetterAuthPlugin;
