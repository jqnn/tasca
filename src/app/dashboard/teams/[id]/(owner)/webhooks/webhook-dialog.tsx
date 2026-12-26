"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { api, type RouterOutputs } from "~/trpc/react";
import { FormDialog } from "~/components/forms/form-dialog";
import { TextField } from "~/components/forms/text-field";
import { webhookFormSchema } from "~/components/forms/schemas";
import { Checkbox } from "~/components/ui/checkbox";
import {
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "~/components/ui/form";
import { stringList } from "~/lib/process-fields";
import { WEBHOOK_EVENTS, WEBHOOK_URL_MAX } from "~/lib/webhooks";

export type WebhookRow =
  RouterOutputs["webhook"]["findAll"]["webhooks"][number];

/** Adds a webhook to a team, or edits `webhook` when given. */
export function WebhookDialog({
  teamId,
  webhook,
  open,
  setOpen,
  onSaved,
}: {
  teamId: number;
  webhook?: WebhookRow | null;
  open: boolean;
  setOpen: (open: boolean) => void;
  onSaved: () => void;
}) {
  const t = useTranslations();
  const create = api.webhook.create.useMutation();
  const update = api.webhook.update.useMutation();
  const idPrefix = React.useId();

  return (
    <FormDialog
      open={open}
      setOpen={setOpen}
      title={webhook ? t("forms.webhook.editTitle") : t("forms.webhook.title")}
      description={t("forms.webhook.description")}
      submitLabel={webhook ? t("common.save") : t("common.create")}
      schema={webhookFormSchema}
      defaultValues={{
        url: webhook?.url ?? "",
        events: webhook
          ? (stringList(webhook.events) as (typeof WEBHOOK_EVENTS)[number][])
          : [...WEBHOOK_EVENTS],
      }}
      contentClassName="sm:max-w-lg"
      onSubmit={async (values) => {
        if (webhook) {
          await update.mutateAsync({
            ...values,
            id: webhook.id,
            active: webhook.active,
          });
        } else {
          await create.mutateAsync({ ...values, teamId });
        }
        onSaved();
        setOpen(false);
      }}
    >
      {({ control }) => (
        <>
          <TextField
            control={control}
            name="url"
            label={t("forms.webhook.url")}
            description={t("forms.webhook.urlHint")}
            placeholder="https://example.com/hooks/tasca"
            required
            maxLength={WEBHOOK_URL_MAX}
          />
          <FormField
            control={control}
            name="events"
            render={({ field }) => {
              const selected = field.value ?? [];
              return (
                <FormItem className="gap-1.5">
                  <FormLabel>{t("forms.webhook.events")}</FormLabel>
                  <div className="grid gap-2 rounded-md border p-3 sm:grid-cols-2">
                    {WEBHOOK_EVENTS.map((event) => {
                      const id = `${idPrefix}-${event}`;
                      return (
                        <label
                          key={event}
                          htmlFor={id}
                          className="flex cursor-pointer items-center gap-2 text-sm"
                        >
                          <Checkbox
                            id={id}
                            checked={selected.includes(event)}
                            onCheckedChange={(checked) =>
                              field.onChange(
                                checked === true
                                  ? [...selected, event]
                                  : selected.filter((value) => value !== event),
                              )
                            }
                          />
                          {t(`team.webhooks.events.${eventKey(event)}`)}
                        </label>
                      );
                    })}
                  </div>
                  <FormMessage className="text-xs" />
                </FormItem>
              );
            }}
          />
        </>
      )}
    </FormDialog>
  );
}

/** Message key of an event: `process.created` → `processCreated`. */
export function eventKey(event: (typeof WEBHOOK_EVENTS)[number]) {
  const [scope, action] = event.split(".") as [string, string];
  return `${scope}${action[0]!.toUpperCase()}${action.slice(1)}` as
    | "processCreated"
    | "processCompleted"
    | "processCancelled"
    | "processReopened"
    | "projectCreated"
    | "projectCompleted"
    | "projectReopened";
}
