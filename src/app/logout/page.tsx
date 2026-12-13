"use client";

import { useEffect, useRef } from "react";
import { authClient } from "~/lib/auth-client";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

export default function LogoutPage() {
  const t = useTranslations("common");
  const router = useRouter();
  const started = useRef(false);

  useEffect(() => {
    // Guard against the double effect run in React Strict Mode.
    if (started.current) return;
    started.current = true;

    authClient
      .endSession()
      .then(() => router.replace("/"))
      .catch((e) => {
        console.error(e);
      });
  }, [router]);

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
