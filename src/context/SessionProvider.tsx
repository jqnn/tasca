"use client";

import { createContext, type ReactNode, useContext, useEffect } from "react";
import { authClient } from "~/lib/auth-client";
import type { Session } from "~/server/auth/session";

const SessionContext = createContext<Session | null>(null);

/** Minimum time between two session checks. */
const CHECK_INTERVAL_MS = 5 * 60 * 1000;

/**
 * Provides the session loaded by the server. When the tab regains focus, the
 * session is checked (which also extends it, see `updateAge`); if it ended,
 * e.g. because the user signed out elsewhere, the login page is shown.
 */
export function SessionProvider({
  session,
  children,
}: {
  session: Session;
  children: ReactNode;
}) {
  useEffect(() => {
    let lastCheck = Date.now();

    const check = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastCheck < CHECK_INTERVAL_MS) return;
      lastCheck = Date.now();

      authClient
        .getSession()
        .then(({ data, error }) => {
          // only a definite "signed out", never a network or server error
          if (!error && !data) window.location.assign("/");
        })
        .catch(() => undefined);
    };

    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, []);

  return (
    <SessionContext.Provider value={session}>
      {children}
    </SessionContext.Provider>
  );
}

/** The current session; null outside the dashboard. */
export function useSession() {
  return { data: useContext(SessionContext) };
}
