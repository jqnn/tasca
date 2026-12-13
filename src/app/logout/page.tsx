"use client";

import { useEffect, useRef } from "react";
import { authClient } from "~/lib/auth-client";
import { useTranslations } from "next-intl";

export default function LogoutPage() {
  const t = useTranslations("common");
  const started = useRef(false);

  useEffect(() => {
    // Guard against the double effect run in React Strict Mode.
    if (started.current) return;
    started.current = true;

    authClient
      .endSession()
      .then(({ error }) => {
        // the client reports HTTP errors instead of throwing
        if (error) console.error("Sign-out failed:", error);
        // a full load: the client caches (router, queries) must not keep
        // the previous account's pages and data for the next sign-in
        window.location.replace("/");
      })
      .catch((e) => {
        console.error(e);
      });
  }, []);

  return (
    <div
      role="status"
      className="flex min-h-svh flex-col items-center justify-center gap-4"
    >
      <div
        aria-hidden="true"
        className="border-primary/25 border-t-primary size-7 animate-spin rounded-full border-[3px] border-solid"
      />
      <p className="text-muted-foreground text-sm">{t("logging-out")}</p>
    </div>
  );
}
