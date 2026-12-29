import "server-only";

import { headers } from "next/headers";
import { cache } from "react";
import { env } from "~/env";
import { db } from "~/server/db";
import {
  consumeRateLimit,
  ipClient,
  rateLimitHeaders,
} from "~/server/rate-limit";

import { AUTH_BASE_URL, betterAuthServer } from "./config";
import { SIGN_IN_PATH, SIGN_OUT_PATH } from "./credentials-plugin";
import { createAuthRouteHandler } from "./handler";
import { getClientIp } from "./rate-limit";
import type { Session } from "./session";

export type { Session, SessionUser } from "./session";

const currentSession = cache(async () =>
  betterAuthServer.api.getSession({
    headers: await headers(),
    query: { disableRefresh: true },
  }),
);

/**
 * Session of the current request, or null when signed out. Cached per
 * request. Does not extend the session; the client does that (see
 * `SessionProvider`), because server components cannot set cookies.
 */
export const auth = cache(async (): Promise<Session | null> => {
  const result = await currentSession();
  if (!result) return null;

  const { session, user } = result;
  // deactivating a user deletes their sessions; this covers the race with a
  // sign-in that was already in progress
  if (user.active === false) return null;
  return {
    user: {
      id: String(user.id),
      userName: user.name,
      displayName: user.displayName ?? null,
      // nullable in tasca's table, unlike in Better Auth's default schema
      email: user.email ?? null,
      image: user.image ?? null,
    },
    expires: session.expiresAt.toISOString(),
  };
});

/** Signs a user out everywhere except in the browser of this request. */
export async function endOtherSessions(userId: number) {
  const token = (await currentSession())?.session.token;
  await db.session.deleteMany({
    where: { userId, ...(token && { token: { not: token } }) },
  });
}

/** Route handler for `/api/auth/*`. */
export const handleAuthRequest = createAuthRouteHandler(
  betterAuthServer.handler,
  {
    // the only Better Auth endpoints tasca uses
    endpoints: {
      "/get-session": "GET",
      [SIGN_IN_PATH]: "POST",
      [SIGN_OUT_PATH]: "POST",
    },
    configuredURL: AUTH_BASE_URL,
    trustProxyHeaders: env.AUTH_TRUST_HOST,
    // Sign-ins count against the website rate limit of the client's IP
    // address (on top of the failed-login limit per user name): every attempt
    // costs a password hash or a directory lookup.
    beforeHandle: async (request, path) => {
      if (path !== SIGN_IN_PATH) return null;
      const result = await consumeRateLimit(
        db,
        "web",
        ipClient(getClientIp(request)),
      );
      if (result.allowed) return null;
      return Response.json(
        { code: "TOO_MANY_REQUESTS", message: "Too many requests." },
        { status: 429, headers: rateLimitHeaders(result) },
      );
    },
  },
);
