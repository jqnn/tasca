"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  IconCopy,
  IconDots,
  IconEdit,
  IconEye,
  IconEyeOff,
  IconKey,
  IconPlus,
  IconSend,
  IconTrash,
  IconWebhook,
} from "@tabler/icons-react";
import { api } from "~/trpc/react";
import { PageHeader } from "~/components/ui/site-header";
import { Button } from "~/components/ui/button";
import { Switch } from "~/components/ui/switch";
import { Skeleton } from "~/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "~/components/ui/alert-dialog";
import { QueryView } from "~/components/query-view";
import { EmptyState } from "~/components/ui/empty-state";
import { showErrorToast, showToast } from "~/lib/utils";
import { stringList } from "~/lib/process-fields";
import {
  WEBHOOK_EVENTS,
  WEBHOOKS_PER_TEAM_MAX,
  type WebhookEvent,
} from "~/lib/webhooks";
import {
  eventKey,
  WebhookDialog,
  type WebhookRow,
} from "~/app/dashboard/teams/[id]/(owner)/webhooks/webhook-dialog";

function isKnownEvent(value: string): value is Exclude<WebhookEvent, "ping"> {
  return (WEBHOOK_EVENTS as readonly string[]).includes(value);
}

function Secret({ secret }: { secret: string }) {
  const t = useTranslations();
  const [shown, setShown] = React.useState(false);

  return (
    <div className="flex items-center gap-1">
      <code className="bg-muted rounded px-1.5 py-0.5 font-mono text-xs break-all">
        {shown ? secret : "•".repeat(24)}
      </code>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-7"
        aria-label={
          shown ? t("team.webhooks.hideSecret") : t("team.webhooks.showSecret")
        }
        onClick={() => setShown((value) => !value)}
      >
        {shown ? (
          <IconEyeOff aria-hidden="true" />
        ) : (
          <IconEye aria-hidden="true" />
        )}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-7"
        aria-label={t("team.webhooks.copySecret")}
        onClick={() =>
          void navigator.clipboard
            .writeText(secret)
            .then(() => showToast(t("team.webhooks.secretCopied")))
            .catch(() => showToast(t("api.created.copyFailed")))
        }
      >
        <IconCopy aria-hidden="true" />
      </Button>
    </div>
  );
}

function LastDelivery({ webhook }: { webhook: WebhookRow }) {
  const t = useTranslations();
  const format = useFormatter();
  if (!webhook.lastSentAt) {
    return (
      <span className="text-muted-foreground">
        {t("team.webhooks.neverSent")}
      </span>
    );
  }
  const time = format.dateTime(webhook.lastSentAt, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  return webhook.lastError ? (
    <span className="text-destructive wrap-anywhere">
      {t("team.webhooks.lastFailed", { time, error: webhook.lastError })}
    </span>
  ) : (
    <span className="text-muted-foreground">
      {t("team.webhooks.lastOk", { time, status: webhook.lastStatus ?? 0 })}
    </span>
  );
}

function WebhookCard({
  webhook,
  onEdit,
  onDelete,
  onRotate,
  onChanged,
}: {
  webhook: WebhookRow;
  onEdit: () => void;
  onDelete: () => void;
  onRotate: () => void;
  onChanged: () => Promise<unknown>;
}) {
  const t = useTranslations();
  const toggleId = React.useId();
  const update = api.webhook.update.useMutation({
    // pending until the list is up to date, so the switch does not jump back
    onSuccess: onChanged,
    onError: (error) => showErrorToast(t, error),
  });
  // show the new state right away; it falls back when saving fails
  const active = update.isPending
    ? (update.variables.active ?? webhook.active)
    : webhook.active;
  const test = api.webhook.test.useMutation({
    onSuccess: (result) => {
      void onChanged();
      showToast(
        result.error
          ? t("team.webhooks.testFailed")
          : t("team.webhooks.testOk"),
        result.error ??
          t("team.webhooks.testStatus", { status: result.status ?? 0 }),
      );
    },
    onError: (error) => showErrorToast(t, error),
  });
  const events = stringList(webhook.events).filter(isKnownEvent);

  return (
    <li className="bg-card flex flex-col gap-3 rounded-xl border p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <IconWebhook
            className="text-muted-foreground size-4 shrink-0"
            aria-hidden="true"
          />
          <span className="truncate font-mono text-sm" title={webhook.url}>
            {webhook.url}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <label htmlFor={toggleId} className="text-muted-foreground text-xs">
            {active ? t("team.webhooks.active") : t("team.webhooks.paused")}
          </label>
          <Switch
            id={toggleId}
            checked={active}
            disabled={update.isPending}
            onCheckedChange={(next) =>
              update.mutate({
                id: webhook.id,
                url: webhook.url,
                events,
                active: next,
              })
            }
          />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                loading={test.isPending}
                aria-label={t("team.webhooks.actions")}
              >
                <IconDots aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={onEdit}>
                <IconEdit aria-hidden="true" />
                {t("common.edit")}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={test.isPending}
                onSelect={() => test.mutate({ id: webhook.id })}
              >
                <IconSend aria-hidden="true" />
                {t("team.webhooks.test")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onRotate}>
                <IconKey aria-hidden="true" />
                {t("team.webhooks.rotate")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={onDelete}>
                <IconTrash aria-hidden="true" />
                {t("components.tableActions.delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <ul
        className="flex flex-wrap gap-1.5"
        aria-label={t("forms.webhook.events")}
      >
        {events.map((event) => (
          <li
            key={event}
            className="bg-muted text-muted-foreground rounded-md px-2 py-0.5 text-xs"
          >
            {t(`team.webhooks.events.${eventKey(event)}`)}
          </li>
        ))}
      </ul>

      <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
        <dt className="text-muted-foreground">{t("team.webhooks.secret")}</dt>
        <dd>
          <Secret secret={webhook.secret} />
        </dd>
        <dt className="text-muted-foreground">
          {t("team.webhooks.lastDelivery")}
        </dt>
        <dd>
          <LastDelivery webhook={webhook} />
        </dd>
      </dl>
    </li>
  );
}

/** Same rows and heights as `WebhookCard`. */
export function WebhookSkeleton() {
  return (
    <li className="bg-card flex flex-col gap-3 rounded-xl border p-4">
      <div className="flex h-9 items-center justify-between gap-3">
        <Skeleton className="h-4 w-72 max-w-full" />
        <Skeleton className="h-5 w-20 shrink-0" />
      </div>
      <Skeleton className="h-5 w-56 max-w-full" />
      <div className="flex h-7 items-center">
        <Skeleton className="h-4 w-64 max-w-full" />
      </div>
      <Skeleton className="h-4 w-48 max-w-full" />
    </li>
  );
}

type Confirm = { kind: "delete" | "rotate"; webhook: WebhookRow };

/** Webhooks of a team: where tasca sends the team's events. */
export default function TeamWebhooks({ teamId }: { teamId: number }) {
  const t = useTranslations();
  const utils = api.useUtils();
  const query = api.webhook.findAll.useQuery({ id: teamId });
  const data = query.data;
  const [editing, setEditing] = React.useState<WebhookRow | "new" | null>(null);
  const [confirm, setConfirm] = React.useState<Confirm | null>(null);
  const refresh = () => utils.webhook.findAll.invalidate({ id: teamId });

  const remove = api.webhook.delete.useMutation({
    onSuccess: async () => {
      await refresh();
      setConfirm(null);
    },
    onError: (error) => showErrorToast(t, error),
  });
  const rotate = api.webhook.rotateSecret.useMutation({
    onSuccess: async () => {
      await refresh();
      setConfirm(null);
      showToast(t("team.webhooks.rotated"));
    },
    onError: (error) => showErrorToast(t, error),
  });

  const full = (data?.webhooks.length ?? 0) >= WEBHOOKS_PER_TEAM_MAX;

  const addButton = (
    <Button
      onClick={() => setEditing("new")}
      disabled={!data || full}
      title={
        full
          ? t("team.webhooks.limit", { max: WEBHOOKS_PER_TEAM_MAX })
          : undefined
      }
    >
      <IconPlus aria-hidden="true" />
      {t("team.webhooks.add")}
    </Button>
  );

  return (
    <>
      <PageHeader
        title={t("team.webhooks.title")}
        description={t("team.webhooks.description")}
        actions={addButton}
      />

      {data && !data.enabled && (
        <p
          role="status"
          className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm"
        >
          {t("team.webhooks.disabled")}
        </p>
      )}

      <QueryView
        query={query}
        errorTitle={t("team.loadError.webhooks")}
        loading={
          <ul className="flex flex-col gap-3" aria-busy="true">
            <WebhookSkeleton />
            <WebhookSkeleton />
          </ul>
        }
      >
        {({ webhooks }) =>
          webhooks.length === 0 ? (
            <EmptyState
              icon={<IconWebhook />}
              title={t("team.webhooks.emptyTitle")}
              description={t("team.webhooks.empty")}
              action={addButton}
            />
          ) : (
            <ul className="flex flex-col gap-3">
              {webhooks.map((webhook) => (
                <WebhookCard
                  key={webhook.id}
                  webhook={webhook}
                  onEdit={() => setEditing(webhook)}
                  onDelete={() => setConfirm({ kind: "delete", webhook })}
                  onRotate={() => setConfirm({ kind: "rotate", webhook })}
                  onChanged={refresh}
                />
              ))}
            </ul>
          )
        }
      </QueryView>

      <section className="text-muted-foreground mt-8 flex flex-col gap-2 text-sm">
        <h2 className="text-foreground font-medium">
          {t("team.webhooks.howTitle")}
        </h2>
        <p>{t("team.webhooks.how")}</p>
        <pre className="bg-muted overflow-x-auto rounded-lg p-3 font-mono text-xs">
          {`POST <url>
Content-Type: application/json
X-Tasca-Event: process.completed
X-Tasca-Delivery: <uuid>
X-Tasca-Signature: sha256=<HMAC-SHA256(secret, body)>

{ "id", "event", "createdAt", "team": { "id", "name" },
  "actor": { "id", "userName" } | null, "data": { ... } }`}
        </pre>
      </section>

      {editing !== null && (
        <WebhookDialog
          teamId={teamId}
          webhook={editing === "new" ? null : editing}
          open={true}
          setOpen={(open) => {
            if (!open) setEditing(null);
          }}
          onSaved={() => void refresh()}
        />
      )}

      <AlertDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm?.kind === "rotate"
                ? t("team.webhooks.rotateTitle")
                : t("team.webhooks.deleteTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.kind === "rotate"
                ? t("team.webhooks.rotateMessage")
                : t("team.webhooks.deleteMessage", {
                    url: confirm?.webhook.url ?? "",
                  })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant={confirm?.kind === "rotate" ? "default" : "destructive"}
              loading={rotate.isPending || remove.isPending}
              onClick={(event) => {
                // stays open until the server has answered
                event.preventDefault();
                if (!confirm) return;
                if (confirm.kind === "rotate") {
                  rotate.mutate({ id: confirm.webhook.id });
                } else {
                  remove.mutate({ id: confirm.webhook.id });
                }
              }}
            >
              {confirm?.kind === "rotate"
                ? t("team.webhooks.rotate")
                : t("components.tableActions.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
