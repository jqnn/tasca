"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { api } from "~/trpc/react";
import { ConfirmDeleteDialog } from "~/components/dialogs/delete-dialog";
import { isDemoRestrictedError } from "~/lib/demo";
import { cn, showErrorToast, showToast } from "~/lib/utils";

/** Refreshes the template lists and the template after a status change. */
function useRefreshTemplate() {
  const utils = api.useUtils();
  return React.useCallback(
    (id: number) => {
      void utils.template.findAll.invalidate();
      void utils.template.find.invalidate({ id });
    },
    [utils],
  );
}

/**
 * Asks before deactivating a template. Templates are deactivated instead of
 * deleted, so the processes started from them stay.
 */
export function DeactivateTemplateDialog({
  templateId,
  onClose,
}: {
  templateId: number;
  onClose: () => void;
}) {
  const t = useTranslations();
  const refresh = useRefreshTemplate();
  const mutation = api.template.setActive.useMutation();

  return (
    <ConfirmDeleteDialog
      open={true}
      setOpen={(value) => {
        if (!value) onClose();
      }}
      mutation={mutation}
      data={{ id: templateId, active: false }}
      onDelete={() => refresh(templateId)}
      dialogMessages="team.templates.deactivate.dialog"
      mutationMessages={{
        loading: "team.templates.deactivate.loading",
        success: "team.templates.deactivate.success",
      }}
      confirmLabel={t("team.templates.deactivate.action")}
    />
  );
}

/** Activates a deactivated template again (no confirmation needed). */
export function useActivateTemplate() {
  const t = useTranslations();
  const refresh = useRefreshTemplate();
  const { mutate } = api.template.setActive.useMutation();

  return React.useCallback(
    (id: number) => {
      mutate(
        { id, active: true },
        {
          onSuccess: () => {
            refresh(id);
            showToast(
              t("team.templates.activate.success.title"),
              t("team.templates.activate.success.message"),
            );
          },
          onError: (error) =>
            showErrorToast(
              t,
              isDemoRestrictedError(error) ? "demo.restricted" : undefined,
            ),
        },
      );
    },
    [t, mutate, refresh],
  );
}

/** "Active" or "Deactivated" as a small pill. */
export function TemplateStatusBadge({ active }: { active: boolean }) {
  const t = useTranslations();
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap",
        active
          ? "bg-accent text-accent-foreground"
          : "bg-muted text-muted-foreground",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 rounded-full",
          active ? "bg-accent-foreground" : "bg-muted-foreground/60",
        )}
      />
      {active
        ? t("team.templates.status.active")
        : t("team.templates.status.inactive")}
    </span>
  );
}
