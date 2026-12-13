import "server-only";

import { headers } from "next/headers";
import { cache } from "react";
import { env } from "~/env";

import { AUTH_BASE_URL, betterAuthServer } from "./config";
import { SIGN_IN_PATH, SIGN_OUT_PATH } from "./credentials-plugin";
import { createAuthRouteHandler } from "./handler";
import type { Session } from "./session";

export type { Session, SessionUser } from "./session";

/**
 * Session of the current request, or null when signed out. Cached per
 * request. Does not extend the session; the client does that (see
 * `SessionProvider`), because server components cannot set cookies.
 */
export const auth = cache(async (): Promise<Session | null> => {
  const result = await betterAuthServer.api.getSession({
    headers: await headers(),
    query: { disableRefresh: true },
  });
  if (!result) return null;

  const { session, user } = result;
  return {
    user: {
      id: String(user.id),
      userName: user.name,
      displayName: user.displayName ?? null,
      // nullable in tasca's table, unlike in Better Auth's default schema
      email: (user.email as string | null) ?? null,
      image: user.image ?? null,
    },
    expires: session.expiresAt.toISOString(),
  };
});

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
  },
);
