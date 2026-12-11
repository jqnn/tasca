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
import { useTranslations } from "next-intl";
import {
  defaultMutationMessages,
  type MutationMessages,
} from "~/types/dialog-types";
import { api } from "~/trpc/react";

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
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  mutation: UseTRPCMutationResult<unknown, unknown, TInput, unknown>;
  data: TInput;
  onDelete?: (() => void) | null;
  mutationMessages?: MutationMessages;
  dialogMessages?: string;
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
      t(`${mutationMessages.loading}.title`),
      t(`${mutationMessages.loading}.message`),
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
          t(`${mutationMessages.success}.title`),
          t(`${mutationMessages.success}.message`),
        );
      },
      onError: () => {
        showErrorToast(t);
      },
    });
  };

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t(`${dialogMessages}.title`)}</AlertDialogTitle>
          <AlertDialogDescription>
            {t(`${dialogMessages}.description`)}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            disabled={mutation.isPending}
            onClick={handleConfirm}
          >
            {t("common.delete")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
