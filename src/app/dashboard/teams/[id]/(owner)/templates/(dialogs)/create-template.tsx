import * as React from "react";
import { useTranslations } from "next-intl";
import { notFound } from "next/navigation";
import type { Template } from "@prisma/client";
import { api } from "~/trpc/react";
import { useTeam } from "~/context/TeamProvider";
import { completeCreate, FormDialog } from "~/components/forms/form-dialog";
import { TextField } from "~/components/forms/text-field";
import { SelectField } from "~/components/forms/select-field";
import { createTemplateFormSchema } from "~/components/forms/schemas";

/** Creates a template, or edits `template` when given. */
export default function CreateTemplateDialog({
  template,
  open,
  setOpen,
  onCreate,
}: {
  template?: Template | null;
  open: boolean;
  setOpen: (open: boolean) => void;
  onCreate?: (template: Template) => void | null;
}) {
  const t = useTranslations();
  const team = useTeam();
  const createMutation = api.template.create.useMutation();
  const updateMutation = api.template.update.useMutation();

  if (!team) {
    return notFound();
  }

  return (
    <FormDialog
      open={open}
      setOpen={setOpen}
      title={
        template ? t("forms.template.editTitle") : t("forms.template.title")
      }
      description={
        template
          ? t("forms.template.editDescription")
          : t("forms.template.description")
      }
      submitLabel={template ? t("common.save") : t("common.create")}
      schema={createTemplateFormSchema}
      defaultValues={
        template
          ? {
              name: template.name,
              description: template.description ?? "",
              signature: template.needsSignature ? "true" : "false",
            }
          : { name: "", description: "" }
      }
      onSubmit={async (values) => {
        const saved = template
          ? await updateMutation.mutateAsync({ ...values, id: template.id })
          : await createMutation.mutateAsync({
              ...values,
              teamId: team.team.id,
            });
        completeCreate(saved, setOpen, onCreate);
      }}
    >
      {({ control }) => (
        <>
          <TextField
            control={control}
            name="name"
            label={t("common.name")}
            required
            maxLength={100}
          />
          <TextField
            control={control}
            name="description"
            label={t("common.description")}
            maxLength={1000}
          />
          <SelectField
            control={control}
            name="signature"
            label={t("forms.template.signature")}
            placeholder={t("forms.template.signaturePlaceholder")}
            required
            options={[
              { value: "true", label: t("forms.yes") },
              { value: "false", label: t("forms.no") },
            ]}
          />
        </>
      )}
    </FormDialog>
  );
}
