"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { IconAlertCircle } from "@tabler/icons-react";
import { api } from "~/trpc/react";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { UserAvatar } from "~/components/user-avatar";
import { toAvatarDataUrl } from "~/lib/avatar";
import { showErrorToast, showToast } from "~/lib/utils";

/** Lets the signed-in user upload, replace or remove their profile picture. */
export function ProfileImageDialog({
  open,
  setOpen,
  name,
  image,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Shown as initials while there is no picture. */
  name: string;
  /** The current picture. */
  image: string | null;
}) {
  const t = useTranslations();
  const router = useRouter();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const errorId = React.useId();
  // undefined: unchanged, null: removed
  const [draft, setDraft] = React.useState<string | null | undefined>();
  const [error, setError] = React.useState<string | null>(null);

  const mutation = api.user.updateProfileImage.useMutation({
    onSuccess: ({ image: saved }) => {
      const key = saved ? "saved" : "removed";
      showToast(
        t(`user.profileImage.${key}.title`),
        t(`user.profileImage.${key}.message`),
      );
      close();
      // reloads the session, so the sidebar shows the new picture
      router.refresh();
    },
    onError: (failure) => showErrorToast(t, failure),
  });

  const shown = draft === undefined ? image : draft;

  function close() {
    setDraft(undefined);
    setError(null);
    setOpen(false);
  }

  async function choose(file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      setDraft(await toAvatarDataUrl(file));
    } catch {
      setError(t("user.profileImage.unreadable"));
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !mutation.isPending) close();
      }}
    >
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{t("user.profileImage.title")}</DialogTitle>
          <DialogDescription>
            {t("user.profileImage.description")}
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-4 py-4">
          <div role="img" aria-label={t("user.profileImage.preview")}>
            <UserAvatar name={name} image={shown} size={96} />
          </div>
          <div className="flex flex-col items-start gap-2">
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              onChange={(event) => {
                void choose(event.target.files?.[0]);
                // allows choosing the same file again
                event.target.value = "";
              }}
            />
            <Button
              type="button"
              variant="outline"
              disabled={mutation.isPending}
              onClick={() => inputRef.current?.click()}
            >
              {shown
                ? t("user.profileImage.change")
                : t("user.profileImage.choose")}
            </Button>
            {shown && (
              <Button
                type="button"
                variant="ghost"
                disabled={mutation.isPending}
                onClick={() => {
                  setError(null);
                  setDraft(null);
                }}
              >
                {t("user.profileImage.remove")}
              </Button>
            )}
          </div>
        </div>

        <p
          id={errorId}
          role="alert"
          className="text-destructive flex gap-1.5 text-sm empty:hidden"
        >
          {error && (
            <>
              <IconAlertCircle
                aria-hidden="true"
                className="mt-px size-4 shrink-0"
              />
              {error}
            </>
          )}
        </p>

        <DialogFooter>
          <Button
            type="button"
            disabled={draft === undefined}
            loading={mutation.isPending}
            onClick={() => mutation.mutate({ image: draft ?? null })}
          >
            {t("user.profileImage.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
