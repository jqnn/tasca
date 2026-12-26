import * as React from "react";
import { useTranslations } from "next-intl";
import { api } from "~/trpc/react";
import { FormDialog } from "~/components/forms/form-dialog";
import { TextareaField } from "~/components/forms/textarea-field";
import { cancelProcessFormSchema } from "~/components/forms/schemas";
import { useRefreshProcess } from "~/components/instance/use-refresh-process";
import { showToast } from "~/lib/utils";
import { CANCEL_REASON_MAX } from "~/lib/validators/limits";

/** Cancels an open process; it asks why, since others will wonder later. */
export default function CancelProcessDialog({
  processId,
  open,
  setOpen,
}: {
  processId: number;
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  const t = useTranslations();
  const refresh = useRefreshProcess();
  const mutation = api.instance.updateInstanceState.useMutation();

  return (
    <FormDialog
      open={open}
      setOpen={setOpen}
      title={t("team.process.cancel.title")}
      description={t("team.process.cancel.description")}
      submitLabel={t("team.process.cancel.action")}
      submitVariant="destructive"
      schema={cancelProcessFormSchema}
      defaultValues={{ reason: "" }}
      onSubmit={async ({ reason }) => {
        await mutation.mutateAsync({
          id: processId,
          value: "CANCELLED",
          reason,
        });
        await refresh(processId);
        showToast(t("team.process.cancel.done"));
        setOpen(false);
      }}
    >
      {({ control }) => (
        <TextareaField
          control={control}
          name="reason"
          label={t("team.process.cancel.reason")}
          description={t("team.process.cancel.reasonHint")}
          required
          maxLength={CANCEL_REASON_MAX}
          className="min-h-24"
        />
      )}
    </FormDialog>
  );
}
