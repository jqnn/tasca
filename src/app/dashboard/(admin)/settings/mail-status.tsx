"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Loader2Icon } from "lucide-react";
import { IconMailForward } from "@tabler/icons-react";
import { api } from "~/trpc/react";
import { Button } from "~/components/ui/button";
import { showToast } from "~/lib/utils";

/** Whether SMTP is configured, and a button to send a test e-mail. */
export function MailStatus() {
  const t = useTranslations();
  const { data: status } = api.settings.status.useQuery();
  const send = api.settings.sendTestMail.useMutation({
    onSuccess: ({ to }) =>
      showToast(t("admin.settings.notifications.testSent", { to })),
    onError: (error) =>
      showToast(t("admin.settings.notifications.testFailed"), error.message),
  });

  if (!status) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-1">
      <p className="text-muted-foreground text-sm">
        {status.mailConfigured
          ? t("admin.settings.notifications.smtpConfigured")
          : t("admin.settings.notifications.smtpMissing")}
      </p>
      {status.mailConfigured && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={send.isPending}
          onClick={() => send.mutate()}
        >
          {send.isPending ? (
            <Loader2Icon className="animate-spin" aria-hidden="true" />
          ) : (
            <IconMailForward aria-hidden="true" />
          )}
          {t("admin.settings.notifications.test")}
        </Button>
      )}
    </div>
  );
}
