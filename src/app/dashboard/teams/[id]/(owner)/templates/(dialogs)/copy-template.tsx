"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { api } from "~/trpc/react";
import { useTeam } from "~/context/TeamProvider";
import { FormDialog } from "~/components/forms/form-dialog";
import { TextField } from "~/components/forms/text-field";
import { SelectField } from "~/components/forms/select-field";
import { copyTemplateFormSchema } from "~/components/forms/schemas";
import { NAME_MAX } from "~/lib/validators/limits";
import { showToast } from "~/lib/utils";

/** Teams the caller may copy templates into. */
function useAdministeredTeams() {
  const { data, status } = api.team.findAll.useQuery();
  const teams = React.useMemo(
    () =>
      (data ?? [])
        .filter(
          (member) =>
            member.role === "OWNER" || member.role === "ADMINISTRATOR",
        )
        .map((member) => member.team)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [data],
  );
  return { teams, loading: status === "pending" };
}

/**
 * Copies a template with its fields and steps, into its own team (a
 * duplicate) or another team the caller administers.
 */
export default function CopyTemplateDialog({
  template,
  open,
  setOpen,
  onCopied,
}: {
  template: { id: number; name: string };
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Called with the copy; `teamId` tells where it was created. */
  onCopied?: (copy: { id: number; teamId: number }) => void;
}) {
  const t = useTranslations();
  const { team } = useTeam();
  const { teams, loading } = useAdministeredTeams();
  const mutation = api.template.copy.useMutation();

  return (
    <FormDialog
      open={open}
      setOpen={setOpen}
      title={t("forms.copyTemplate.title")}
      description={t("forms.copyTemplate.description", {
        name: template.name,
      })}
      submitLabel={t("forms.copyTemplate.submit")}
      schema={copyTemplateFormSchema}
      defaultValues={{
        name: t("forms.copyTemplate.defaultName", {
          name: template.name,
        }).slice(0, NAME_MAX),
        teamId: String(team.id),
      }}
      submitDisabled={loading}
      onSubmit={async (values) => {
        const copy = await mutation.mutateAsync({ ...values, id: template.id });
        const target = teams.find((item) => item.id === copy.teamId);
        showToast(
          t("forms.copyTemplate.done"),
          copy.teamId === team.id
            ? null
            : t("forms.copyTemplate.doneInTeam", { team: target?.name ?? "" }),
        );
        setOpen(false);
        onCopied?.(copy);
      }}
    >
      {({ control }) => (
        <>
          <TextField
            control={control}
            name="name"
            label={t("common.name")}
            required
            maxLength={NAME_MAX}
          />
          <SelectField
            control={control}
            name="teamId"
            label={t("forms.copyTemplate.team")}
            description={t("forms.copyTemplate.teamHint")}
            required
            loading={loading}
            options={teams.map((item) => ({
              value: String(item.id),
              label: item.personal
                ? t("forms.copyTemplate.personal")
                : item.name,
            }))}
          />
        </>
      )}
    </FormDialog>
  );
}
