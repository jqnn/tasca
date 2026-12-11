import * as React from "react";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import { notFound } from "next/navigation";
import type { Template } from "@prisma/client";
import { api } from "~/trpc/react";
import { useTeam } from "~/context/TeamProvider";
import { completeCreate, FormDialog } from "~/components/forms/form-dialog";
import { TextField } from "~/components/forms/text-field";
import { SelectField } from "~/components/forms/select-field";
import { createTemplateFormSchema } from "~/components/forms/schemas";

export default function CreateTemplateDialog({
  open,
  setOpen,
  onCreate,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  onCreate?: (template: Template) => void | null;
}) {
  const t = useTranslations();
  const team = useTeam();
  const { data: session } = useSession();
  const createMutation = api.template.create.useMutation();

  if (!session) return null;
  if (!team) {
    return notFound();
  }

  return (
    <FormDialog
      open={open}
      setOpen={setOpen}
      title={t("forms.template.title")}
      description={t("forms.template.description")}
      submitLabel={t("common.create")}
      schema={createTemplateFormSchema}
      defaultValues={{ name: "", description: "" }}
      onSubmit={async (values) => {
        const template = await createMutation.mutateAsync({
          ...values,
          teamId: team.team.id,
          userId: session.user?.id ?? "0",
        });
        completeCreate(template, setOpen, onCreate);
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
