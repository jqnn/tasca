"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { IconFlask, IconSwitchHorizontal } from "@tabler/icons-react";
import { api } from "~/trpc/react";
import { nextDemoResetAt } from "~/server/demo/config";

/** Time the server needs to replace the data after the reset is due. */
const RESET_GRACE_MS = 5_000;

/**
 * Tells visitors of a demo instance that their changes are temporary, counts
 * down to the next reset and reloads the data once it has happened.
 */
export function SidebarDemoNotice({
  resetIntervalMinutes,
}: {
  resetIntervalMinutes: number;
}) {
  const t = useTranslations("demo.sidebar");
  const router = useRouter();
  const utils = api.useUtils();
  // computed after mount only, so server and client render the same markup
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    if (resetIntervalMinutes === 0) return;

    const tick = () => setNow(Date.now());
    tick();
    const ticker = setInterval(tick, 15_000);

    let refresh: ReturnType<typeof setTimeout>;
    const scheduleRefresh = () => {
      const resetAt = nextDemoResetAt(resetIntervalMinutes);
      refresh = setTimeout(
        () => {
          // the seeded accounts keep their ids, so the session stays valid
          void utils.invalidate();
          router.refresh();
          tick();
          scheduleRefresh();
        },
        resetAt - Date.now() + RESET_GRACE_MS,
      );
    };
    scheduleRefresh();

    return () => {
      clearInterval(ticker);
      clearTimeout(refresh);
    };
  }, [resetIntervalMinutes, router, utils]);

  let status: string | null = null;
  if (resetIntervalMinutes === 0) {
    status = t("noReset");
  } else if (now !== null) {
    const resetAt = nextDemoResetAt(resetIntervalMinutes, now);
    const previous = resetAt - resetIntervalMinutes * 60_000;
    status =
      now - previous < RESET_GRACE_MS
        ? t("resetting")
        : t("nextReset", {
            minutes: Math.floor((resetAt - now) / 60_000),
          });
  }

  return (
    <aside
      aria-labelledby="demo-notice-title"
      className="bg-sidebar-accent/60 border-sidebar-border flex flex-col gap-2 rounded-lg border p-3 text-xs group-data-[collapsible=icon]:hidden"
    >
      <p
        id="demo-notice-title"
        className="text-sidebar-foreground flex items-center gap-1.5 text-sm font-semibold"
      >
        <IconFlask className="text-primary size-4" aria-hidden="true" />
        {t("title")}
      </p>
      <p className="text-muted-foreground text-pretty">{t("description")}</p>
      <p
        className="text-sidebar-foreground min-h-4 font-medium tabular-nums"
        aria-live="polite"
      >
        {status}
      </p>
      <Link
        href="/logout"
        className="text-primary focus-visible:ring-ring/50 -ml-0.5 inline-flex w-fit items-center gap-1 rounded-sm px-0.5 font-medium outline-none hover:underline focus-visible:ring-[3px]"
      >
        <IconSwitchHorizontal className="size-3.5" aria-hidden="true" />
        {t("switchAccount")}
      </Link>
    </aside>
  );
}
