"use client";

import * as React from "react";
import Link from "next/link";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { Loader2Icon } from "lucide-react";
import {
  IconAlertTriangle,
  IconCircleCheck,
  IconRefresh,
} from "@tabler/icons-react";
import { api } from "~/trpc/react";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { showErrorToast, showToast } from "~/lib/utils";
import { Panel, PanelTitle } from "~/app/dashboard/(admin)/overview/section";

/**
 * `useNow` only ticks every minute, so a timestamp written just now can be
 * slightly ahead of it; clamp it so it never reads "in 17 seconds".
 */
export function pastOrNow(iso: string, now: Date) {
  return new Date(Math.min(Date.parse(iso), now.getTime()));
}

/** Last sync result per directory plus the "sync now" action. */
export function DirectorySyncStatus({ dirty }: { dirty: boolean }) {
  const t = useTranslations();
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const utils = api.useUtils();
  const { data: status } = api.settings.status.useQuery();

  const sync = api.settings.syncDirectories.useMutation({
    onSuccess: async (result) => {
      const failed = result.methods.filter((method) => method.error).length;
      showToast(
        failed > 0
          ? t("admin.settings.directory.syncFailed", { count: failed })
          : t("admin.settings.directory.syncDone"),
      );
      await Promise.all([
        utils.settings.status.invalidate(),
        utils.user.findAll.invalidate(),
        utils.admin.invalidate(),
      ]);
    },
    onError: (error) => {
      if (error.data?.code === "CONFLICT") {
        showToast(t("admin.settings.directory.syncRunning"));
        return;
      }
      showErrorToast(t);
    },
  });

  if (!status) return <Skeleton className="h-28 w-full rounded-xl" />;

  const last = status.lastSync;
  const running = sync.isPending || status.syncRunning;

  return (
    <Panel className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <PanelTitle>{t("admin.settings.directory.statusTitle")}</PanelTitle>
          <p className="text-muted-foreground mt-0.5 text-sm">
            {last ? (
              <>
                {t(
                  last.trigger === "manual"
                    ? "admin.settings.directory.lastManual"
                    : "admin.settings.directory.lastScheduled",
                  {
                    time: format.relativeTime(
                      pastOrNow(last.finishedAt, now),
                      now,
                    ),
                  },
                )}
              </>
            ) : (
              t("admin.settings.directory.never")
            )}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={running || status.directories === 0}
          onClick={() => sync.mutate()}
        >
          {running ? (
            <Loader2Icon className="animate-spin" aria-hidden="true" />
          ) : (
            <IconRefresh aria-hidden="true" />
          )}
          {running
            ? t("admin.settings.directory.syncing")
            : t("admin.settings.directory.syncNow")}
        </Button>
      </div>

      {status.directories === 0 ? (
        <p className="text-muted-foreground text-sm">
          {t.rich("admin.settings.directory.noDirectories", {
            link: (chunks) => (
              <Link
                href="/dashboard/authentication"
                className="text-foreground underline underline-offset-4"
              >
                {chunks}
              </Link>
            ),
          })}
        </p>
      ) : (
        last &&
        last.methods.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {last.methods.map((method) => (
              <li
                key={method.authMethodId}
                className="flex items-start gap-3 px-3 py-2.5 text-sm"
              >
                {method.error ? (
                  <IconAlertTriangle
                    className="text-destructive mt-0.5 size-4 shrink-0"
                    aria-hidden="true"
                  />
                ) : (
                  <IconCircleCheck
                    className="text-muted-foreground mt-0.5 size-4 shrink-0"
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-medium break-words">
                    {method.description}
                  </p>
                  <p
                    className={
                      method.error
                        ? "text-destructive text-xs break-words"
                        : "text-muted-foreground text-xs"
                    }
                  >
                    {method.error
                      ? t("admin.settings.directory.error", {
                          message: method.error,
                        })
                      : t("admin.settings.directory.counts", {
                          found: method.found,
                          created: method.created,
                          updated: method.updated,
                          missing: method.missing,
                          skipped: method.skipped,
                        })}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )
      )}

      <p className="text-muted-foreground text-xs">
        {dirty
          ? t("admin.settings.directory.unsavedHint")
          : t("admin.settings.directory.neverDeletes")}
      </p>
    </Panel>
  );
}
