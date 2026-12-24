"use client";

import * as React from "react";
import Link from "next/link";
import { useFormatter, useNow, useTranslations } from "next-intl";
import {
  IconAlertTriangle,
  IconCircleCheck,
  IconRefresh,
} from "@tabler/icons-react";
import { api, type RouterOutputs } from "~/trpc/react";
import { QueryView } from "~/components/query-view";
import { Button } from "~/components/ui/button";
import { Progress } from "~/components/ui/progress";
import { Skeleton } from "~/components/ui/skeleton";
import { cn, showErrorToast, showToast } from "~/lib/utils";
import type { DirectorySyncMethodResult } from "~/lib/settings";
import { Panel, PanelTitle } from "~/app/dashboard/(admin)/overview/section";

/** How often a running sync is asked for its progress. */
const PROGRESS_INTERVAL_MS = 2000;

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
  const utils = api.useUtils();

  const sync = api.settings.syncDirectories.useMutation({
    onSuccess: async (result, input) => {
      // after a retry, only that directory is news
      const synced = input
        ? result.methods.filter(
            (method) => method.authMethodId === input.authMethodId,
          )
        : result.methods;
      const failed = synced.filter((method) => method.error).length;
      showToast(
        failed > 0
          ? t("admin.settings.directory.syncFailed", { count: failed })
          : t("admin.settings.directory.syncDone"),
      );
      await Promise.all([
        utils.settings.status.invalidate(),
        utils.settings.attention.invalidate(),
        utils.user.findAll.invalidate(),
        utils.admin.invalidate(),
      ]);
    },
    onError: (error) => {
      if (error.data?.code === "CONFLICT") {
        showToast(t("admin.settings.directory.syncRunning"));
      } else {
        showErrorToast(t, error);
      }
      void utils.settings.status.invalidate();
    },
  });

  const query = api.settings.status.useQuery(undefined, {
    refetchInterval: ({ state }) =>
      sync.isPending || state.data?.syncRunning ? PROGRESS_INTERVAL_MS : false,
  });

  // a sync started elsewhere (schedule, another administrator) has ended
  const running = query.data?.syncRunning ?? false;
  const wasRunning = React.useRef(running);
  React.useEffect(() => {
    if (wasRunning.current && !running) {
      void utils.settings.attention.invalidate();
    }
    wasRunning.current = running;
  }, [running, utils]);

  return (
    <QueryView
      query={query}
      errorTitle={t("admin.settings.statusLoadError")}
      loading={<DirectorySyncSkeleton />}
      size="compact"
    >
      {(status) => (
        <SyncPanel
          status={status}
          dirty={dirty}
          running={sync.isPending || status.syncRunning}
          retryingId={
            sync.isPending ? (sync.variables?.authMethodId ?? null) : null
          }
          onSync={() => sync.mutate()}
          onRetry={(authMethodId) => sync.mutate({ authMethodId })}
        />
      )}
    </QueryView>
  );
}

function DirectorySyncSkeleton() {
  const t = useTranslations("admin.settings.directory");
  return (
    <Panel className="flex flex-col gap-4">
      <div
        aria-busy="true"
        className="flex flex-wrap items-start justify-between gap-3"
      >
        <div>
          <PanelTitle>{t("statusTitle")}</PanelTitle>
          <div className="mt-0.5 flex h-5 items-center">
            <Skeleton className="h-3.5 w-52" />
          </div>
        </div>
        <Skeleton className="h-9 w-44" />
      </div>
      <p className="text-muted-foreground text-xs">{t("neverDeletes")}</p>
    </Panel>
  );
}

function SyncPanel({
  status,
  dirty,
  running,
  retryingId,
  onSync,
  onRetry,
}: {
  status: RouterOutputs["settings"]["status"];
  dirty: boolean;
  running: boolean;
  /** The directory that is synced on its own right now. */
  retryingId: number | null;
  onSync: () => void;
  onRetry: (authMethodId: number) => void;
}) {
  const t = useTranslations("admin.settings.directory");
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });

  const last = status.lastSync;
  const total = last?.methods.length ?? 0;
  const failed = last?.methods.filter((method) => method.error).length ?? 0;

  return (
    <Panel className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <PanelTitle>{t("statusTitle")}</PanelTitle>
          <p className="text-muted-foreground mt-0.5 text-sm">
            {last
              ? t(last.trigger === "manual" ? "lastManual" : "lastScheduled", {
                  time: format.relativeTime(
                    pastOrNow(last.finishedAt, now),
                    now,
                  ),
                })
              : t("never")}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={running || status.directories === 0}
          loading={running && retryingId === null}
          onClick={onSync}
        >
          <IconRefresh aria-hidden="true" />
          {t("syncNow")}
        </Button>
      </div>

      {running && <SyncProgress progress={status.syncProgress} />}

      {!running && failed > 0 && total > 1 && (
        <p
          role="status"
          className="text-destructive flex gap-2 text-sm font-medium"
        >
          <IconAlertTriangle
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0"
          />
          {t("partlyFailed", { failed, total, ok: total - failed })}
        </p>
      )}

      {status.directories === 0 ? (
        <p className="text-muted-foreground text-sm">
          {t.rich("noDirectories", {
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
        total > 0 && (
          <ul className="divide-y rounded-lg border">
            {last.methods.map((method) => (
              <DirectoryRow
                key={method.authMethodId}
                method={method}
                running={running}
                retrying={retryingId === method.authMethodId}
                onRetry={() => onRetry(method.authMethodId)}
              />
            ))}
          </ul>
        )
      )}

      <p className="text-muted-foreground text-xs">
        {dirty ? t("unsavedHint") : t("neverDeletes")}
      </p>
    </Panel>
  );
}

/** Which directory the sync is busy with and how many are left. */
function SyncProgress({
  progress,
}: {
  progress: RouterOutputs["settings"]["status"]["syncProgress"];
}) {
  const t = useTranslations("admin.settings.directory");
  const label = progress
    ? t("progress", {
        current: progress.current,
        total: progress.total,
        name: progress.description,
      })
    : t("runningNow");
  return (
    <div role="status" className="flex flex-col gap-1.5">
      <p className="text-sm wrap-anywhere">{label}</p>
      {/* how far a single directory is, is unknown, so show no bar for it */}
      {progress && progress.total > 1 && (
        <Progress
          aria-label={label}
          value={((progress.current - 1) / progress.total) * 100}
          className="h-1.5"
        />
      )}
    </div>
  );
}

function DirectoryRow({
  method,
  running,
  retrying,
  onRetry,
}: {
  method: DirectorySyncMethodResult;
  running: boolean;
  retrying: boolean;
  onRetry: () => void;
}) {
  const t = useTranslations("admin.settings.directory");
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const failed = method.error !== null;
  const Icon = failed ? IconAlertTriangle : IconCircleCheck;

  return (
    <li className="flex flex-wrap items-start gap-3 px-3 py-2.5 text-sm">
      <Icon
        aria-hidden="true"
        className={cn(
          "mt-0.5 size-4 shrink-0",
          failed ? "text-destructive" : "text-muted-foreground",
        )}
      />
      <div className="min-w-0 flex-1 basis-48">
        <p className="font-medium wrap-anywhere">{method.description}</p>
        <p
          className={cn(
            "text-xs wrap-anywhere",
            failed ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {failed
            ? t("error", { message: method.error ?? "" })
            : t("counts", {
                found: method.found,
                created: method.created,
                updated: method.updated,
                missing: method.missing,
                skipped: method.skipped,
              })}
        </p>
        {method.retriedAt && (
          <p className="text-muted-foreground text-xs">
            {t("retried", {
              time: format.relativeTime(pastOrNow(method.retriedAt, now), now),
            })}
          </p>
        )}
      </div>
      {failed && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={t("retryLabel", { name: method.description })}
          disabled={running}
          loading={retrying}
          onClick={onRetry}
        >
          {t("retry")}
        </Button>
      )}
    </li>
  );
}
