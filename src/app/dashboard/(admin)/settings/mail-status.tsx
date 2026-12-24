"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { IconMailForward } from "@tabler/icons-react";
import { api } from "~/trpc/react";
import { QueryView } from "~/components/query-view";
import { Button } from "~/components/ui/button";
import { StatusLineSkeleton } from "~/app/dashboard/(admin)/settings/audit-retention-status";
import { showErrorToast, showToast } from "~/lib/utils";

/** Whether SMTP is configured, and a button to send a test e-mail. */
export function MailStatus() {
  const t = useTranslations();
  const query = api.settings.status.useQuery();
  const send = api.settings.sendTestMail.useMutation({
    onSuccess: ({ to }) =>
      showToast(t("admin.settings.notifications.testSent", { to })),
    onError: (error) => {
      const code = error.data?.code;
      if (code === "BAD_GATEWAY" || code === "PRECONDITION_FAILED") {
        // what the mail server answered, or what is missing
        toast.error(t("admin.settings.notifications.testFailed"), {
          description: error.message,
          duration: 8000,
        });
      } else {
        showErrorToast(t, error);
      }
    },
  });

  return (
    <QueryView
      query={query}
      errorTitle={t("admin.settings.statusLoadError")}
      loading={<StatusLineSkeleton />}
      size="compact"
    >
      {(status) => (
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
              loading={send.isPending}
              onClick={() => send.mutate()}
            >
              <IconMailForward aria-hidden="true" />
              {t("admin.settings.notifications.test")}
            </Button>
          )}
        </div>
      )}
    </QueryView>
  );
}
