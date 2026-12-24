"use client";

import * as React from "react";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { IconTrash } from "@tabler/icons-react";
import { api } from "~/trpc/react";
import { QueryView } from "~/components/query-view";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { showErrorToast, showToast } from "~/lib/utils";
import { pastOrNow } from "~/app/dashboard/(admin)/settings/directory-sync-status";

/** Oldest audit entry, last cleanup and a "clean up now" action. */
export function AuditRetentionStatus({
  retentionDays,
  dirty,
}: {
  /** The saved retention; the button applies it, not unsaved input. */
  retentionDays: number;
  dirty: boolean;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const utils = api.useUtils();
  const query = api.settings.status.useQuery();

  const prune = api.settings.pruneAuditLog.useMutation({
    onSuccess: async ({ deleted }) => {
      showToast(t("admin.settings.audit.pruned", { count: deleted }));
      await Promise.all([
        utils.settings.status.invalidate(),
        utils.admin.auditLog.invalidate(),
      ]);
    },
    onError: (error) => showErrorToast(t, error),
  });

  return (
    <QueryView
      query={query}
      errorTitle={t("admin.settings.statusLoadError")}
      loading={<StatusLineSkeleton button={retentionDays > 0} />}
      size="compact"
    >
      {(status) => (
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div className="text-muted-foreground flex flex-col gap-0.5 text-sm">
            <span>
              {status.oldestAuditEntry
                ? t("admin.settings.audit.oldest", {
                    date: format.dateTime(status.oldestAuditEntry, {
                      dateStyle: "medium",
                    }),
                  })
                : t("admin.settings.audit.empty")}
            </span>
            {status.lastPrune && (
              <span className="text-xs">
                {t("admin.settings.audit.lastPrune", {
                  time: format.relativeTime(
                    pastOrNow(status.lastPrune.at, now),
                    now,
                  ),
                  count: status.lastPrune.deleted,
                })}
              </span>
            )}
          </div>
          {retentionDays > 0 && (
            <Button
              type="button"
              variant="outline"
              disabled={dirty}
              loading={prune.isPending}
              onClick={() => prune.mutate()}
            >
              <IconTrash aria-hidden="true" />
              {t("admin.settings.audit.pruneNow")}
            </Button>
          )}
        </div>
      )}
    </QueryView>
  );
}

/** One line of status text with its button. */
export function StatusLineSkeleton({ button = false }: { button?: boolean }) {
  return (
    <div
      aria-busy="true"
      className="flex h-9 items-center justify-between gap-3 px-1"
    >
      <Skeleton className="h-3.5 w-52" />
      {button && <Skeleton className="h-9 w-40" />}
    </div>
  );
}
