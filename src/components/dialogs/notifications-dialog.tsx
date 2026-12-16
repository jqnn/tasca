"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { api } from "~/trpc/react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Label } from "~/components/ui/label";
import { Switch } from "~/components/ui/switch";
import { Skeleton } from "~/components/ui/skeleton";
import { showErrorToast } from "~/lib/utils";

/** Lets the signed-in user turn their e-mail notifications on or off. */
export function NotificationsDialog({
  open,
  setOpen,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  const t = useTranslations();
  const switchId = React.useId();
  const hintId = React.useId();
  const utils = api.useUtils();
  const { data } = api.user.notificationSettings.useQuery();
  const update = api.user.updateNotificationSettings.useMutation({
    onMutate: ({ emailNotifications }) => {
      utils.user.notificationSettings.setData(undefined, (old) =>
        old ? { ...old, emailNotifications } : old,
      );
    },
    onError: () => {
      void utils.user.notificationSettings.invalidate();
      showErrorToast(t);
    },
  });

  const hint = !data
    ? null
    : !data.available
      ? t("user.notifications.unavailable")
      : !data.email
        ? t("user.notifications.noEmail")
        : t("user.notifications.emailHint", { email: data.email });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{t("user.notifications.title")}</DialogTitle>
          <DialogDescription>
            {t("user.notifications.description")}
          </DialogDescription>
        </DialogHeader>

        {data ? (
          <div className="flex items-start justify-between gap-4 py-2">
            <div className="grid gap-1">
              <Label htmlFor={switchId}>{t("user.notifications.email")}</Label>
              <p id={hintId} className="text-muted-foreground text-xs">
                {hint}
              </p>
            </div>
            <Switch
              id={switchId}
              aria-describedby={hintId}
              checked={data.emailNotifications}
              disabled={!data.available || !data.email}
              onCheckedChange={(checked) =>
                update.mutate({ emailNotifications: checked })
              }
            />
          </div>
        ) : (
          <Skeleton className="h-12 w-full" />
        )}
      </DialogContent>
    </Dialog>
  );
}
