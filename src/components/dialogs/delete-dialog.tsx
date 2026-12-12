"use client";

import type { UseTRPCMutationResult } from "@trpc/react-query/shared";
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
import { showErrorToast, showToast } from "~/lib/utils";
import { isDemoRestrictedError } from "~/lib/demo";
import { useTranslations } from "next-intl";
import { messageKey } from "~/lib/i18n";
import {
  defaultMutationMessages,
  type MutationMessages,
} from "~/types/dialog-types";
import { api } from "~/trpc/react";
import { buttonVariants } from "~/components/ui/button";
import { Loader2Icon } from "lucide-react";

/**
 * Generic confirmation dialog for destructive mutations.
 *
 * `mutationMessages.loading` / `mutationMessages.success` are message key
 * prefixes; each must provide a `.title` and a `.message` entry.
 * If `onDelete` is omitted, all tRPC queries are invalidated after success.
 */
export function ConfirmDeleteDialog<TInput>({
  open,
  setOpen,
  mutation,
  data,
  onDelete,
  mutationMessages = defaultMutationMessages,
  dialogMessages = "common.dialog",
  confirmLabel,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  mutation: UseTRPCMutationResult<unknown, unknown, TInput, unknown>;
  data: TInput;
  onDelete?: (() => void) | null;
  mutationMessages?: MutationMessages;
  dialogMessages?: string;
  /** Label of the confirm button; defaults to "Delete". */
  confirmLabel?: string;
}) {
  const t = useTranslations();
  const utils = api.useUtils();

  const handleConfirm = () => {
    if (!data) {
      showErrorToast(t);
      setOpen(false);
      return;
    }

    showToast(
      t(messageKey(`${mutationMessages.loading}.title`)),
      t(messageKey(`${mutationMessages.loading}.message`)),
    );
    mutation.mutate(data, {
      onSuccess: () => {
        if (onDelete) {
          onDelete();
        } else {
          void utils.invalidate();
        }

        setOpen(false);
        showToast(
          t(messageKey(`${mutationMessages.success}.title`)),
          t(messageKey(`${mutationMessages.success}.message`)),
        );
      },
      onError: (error) => {
        showErrorToast(
          t,
          isDemoRestrictedError(error) ? "demo.restricted" : undefined,
        );
      },
    });
  };

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t(messageKey(`${dialogMessages}.title`))}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t(messageKey(`${dialogMessages}.description`))}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            disabled={mutation.isPending}
            className={buttonVariants({ variant: "destructive" })}
            onClick={(event) => {
              // keep the dialog open until the mutation has settled
              event.preventDefault();
              handleConfirm();
            }}
          >
            {mutation.isPending && (
              <Loader2Icon className="animate-spin" aria-hidden="true" />
            )}
            {confirmLabel ?? t("common.delete")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
