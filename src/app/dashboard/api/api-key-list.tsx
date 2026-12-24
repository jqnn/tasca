"use client";

import * as React from "react";
import Link from "next/link";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { IconBook, IconKey, IconPlus, IconTrash } from "@tabler/icons-react";

import { api } from "~/trpc/react";
import { Button } from "~/components/ui/button";
import { ConfirmDeleteDialog } from "~/components/dialogs/delete-dialog";
import { QueryView } from "~/components/query-view";
import { Skeleton } from "~/components/ui/skeleton";
import { EmptyState } from "~/components/ui/empty-state";
import { PageHeader } from "~/components/ui/site-header";
import { ListSkeleton } from "~/components/list-toolbar";
import CreateApiKeyDialog from "~/app/dashboard/api/(dialogs)/create-api-key";
import ApiKeyCreatedDialog from "~/app/dashboard/api/(dialogs)/api-key-created";
import { cn } from "~/lib/utils";

export function ApiKeySkeleton() {
  return (
    <li className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3.5">
      <div className="min-w-0 flex-1 basis-56">
        <div className="flex h-6 items-center">
          <Skeleton className="h-4 w-36" />
        </div>
        <div className="mt-0.5 flex h-4 items-center">
          <Skeleton className="h-3 w-24" />
        </div>
      </div>
      <Skeleton className="h-4 w-64 max-w-full" />
      <Skeleton className="size-9" />
    </li>
  );
}

export default function ApiKeyList({ baseUrl }: { baseUrl: string }) {
  const t = useTranslations();
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const utils = api.useUtils();
  const [createOpen, setCreateOpen] = React.useState(false);
  const [createdKey, setCreatedKey] = React.useState<string | null>(null);
  const [revokeId, setRevokeId] = React.useState<number | null>(null);
  const apiKeys = api.apiKeys.findAll.useQuery();
  const deleteMutation = api.apiKeys.delete.useMutation();

  const newButton = (
    <Button onClick={() => setCreateOpen(true)}>
      <IconPlus aria-hidden="true" />
      {t("api.keys.new")}
    </Button>
  );

  return (
    <div className="w-full">
      <PageHeader
        title={t("api.keys.title")}
        description={t("api.keys.description")}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/dashboard/api/docs">
                <IconBook aria-hidden="true" />
                {t("api.keys.docs")}
              </Link>
            </Button>
            {newButton}
          </>
        }
      />

      <QueryView
        query={apiKeys}
        errorTitle={t("api.keys.loadError")}
        loading={<ListSkeleton rows={2} row={<ApiKeySkeleton />} />}
      >
        {(data) =>
          data.length === 0 ? (
            <EmptyState
              icon={<IconKey />}
              title={t("api.keys.empty.title")}
              description={t("api.keys.empty.description")}
              action={newButton}
            />
          ) : (
            <ul className="divide-y overflow-hidden rounded-lg border">
              {data.map((apiKey) => {
                const expired =
                  apiKey.expiresAt !== null && apiKey.expiresAt <= now;
                return (
                  <li
                    key={apiKey.id}
                    className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3.5"
                  >
                    <div className="min-w-0 flex-1 basis-56">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                        <p className="font-medium wrap-anywhere">
                          {apiKey.name}
                        </p>
                        {expired && (
                          <span className="bg-destructive/10 text-destructive inline-flex h-5 items-center rounded-full px-2 text-xs font-medium">
                            {t("api.keys.expired")}
                          </span>
                        )}
                      </div>
                      <p className="text-muted-foreground mt-0.5 font-mono text-xs">
                        {apiKey.prefix}…
                      </p>
                    </div>

                    <p className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-sm">
                      <span>
                        {t("api.keys.createdOn", {
                          date: format.dateTime(apiKey.createdAt, {
                            dateStyle: "medium",
                          }),
                        })}
                      </span>
                      {apiKey.lastUsedAt ? (
                        <time
                          dateTime={apiKey.lastUsedAt.toISOString()}
                          title={format.dateTime(apiKey.lastUsedAt, {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        >
                          {t("api.keys.lastUsed", {
                            date: format.relativeTime(apiKey.lastUsedAt, now),
                          })}
                        </time>
                      ) : (
                        <span>{t("api.keys.neverUsed")}</span>
                      )}
                      <span className={cn(expired && "text-destructive")}>
                        {apiKey.expiresAt
                          ? t("api.keys.expiresOn", {
                              date: format.dateTime(apiKey.expiresAt, {
                                dateStyle: "medium",
                              }),
                            })
                          : t("api.keys.noExpiry")}
                      </span>
                    </p>

                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-muted-foreground hover:text-destructive"
                      aria-label={t("api.keys.revokeLabel", {
                        name: apiKey.name,
                      })}
                      title={t("api.keys.revoke")}
                      onClick={() => setRevokeId(apiKey.id)}
                    >
                      <IconTrash aria-hidden="true" />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )
        }
      </QueryView>

      {createOpen && (
        <CreateApiKeyDialog
          open={createOpen}
          setOpen={setCreateOpen}
          onCreate={(created) => {
            const { key, ...row } = created;
            utils.apiKeys.findAll.setData(undefined, (old) =>
              // unknown is not empty: leave it to the refetch below
              old ? [row, ...old] : old,
            );
            void utils.apiKeys.findAll.invalidate();
            setCreatedKey(key);
          }}
        />
      )}

      {createdKey !== null && (
        <ApiKeyCreatedDialog
          apiKey={createdKey}
          baseUrl={baseUrl}
          onClose={() => setCreatedKey(null)}
        />
      )}

      {revokeId !== null && (
        <ConfirmDeleteDialog
          open={true}
          setOpen={(value) => {
            if (value) return;
            setRevokeId(null);
          }}
          data={{ id: revokeId }}
          mutation={deleteMutation}
          confirmLabel={t("api.keys.revoke")}
          dialogMessages="api.keys.dialog"
          mutationMessages={{
            loading: "api.keys.revoking",
            success: "api.keys.revoked",
          }}
          onDelete={() => {
            utils.apiKeys.findAll.setData(undefined, (old) =>
              old?.filter((item) => item.id !== revokeId),
            );
          }}
        />
      )}
    </div>
  );
}
