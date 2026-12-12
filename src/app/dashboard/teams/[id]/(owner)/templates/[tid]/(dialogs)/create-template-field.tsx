import * as React from "react";
import { useTranslations } from "next-intl";
import { beautifyFieldType } from "~/lib/utils";
import { FieldType, type TemplateField } from "@prisma/client";
import { api } from "~/trpc/react";
import { completeCreate, FormDialog } from "~/components/forms/form-dialog";
import { TextField } from "~/components/forms/text-field";
import { SelectField } from "~/components/forms/select-field";
import { createTemplateFieldFormSchema } from "~/components/forms/schemas";

export default function CreateTemplateFieldDialog({
  templateId,
  order,
  open,
  setOpen,
  onCreate,
}: {
  templateId: number;
  order: number;
  open: boolean;
  setOpen: (open: boolean) => void;
  onCreate?: (template: TemplateField) => void | null;
}) {
  const t = useTranslations();
  const createMutation = api.templateField.create.useMutation();

  return (
    <FormDialog
      open={open}
      setOpen={setOpen}
      title={t("forms.templateField.title")}
      description={t("forms.templateField.description")}
      submitLabel={t("common.add")}
      schema={createTemplateFieldFormSchema}
      defaultValues={{ label: "", placeHolder: "", fieldType: FieldType.TEXT }}
      onSubmit={async (values) => {
        const field = await createMutation.mutateAsync({
          ...values,
          templateId: templateId,
          order: order,
        });
        completeCreate(field, setOpen, onCreate);
      }}
    >
      {({ control }) => (
        <>
          <TextField
            control={control}
            name="label"
            label={t("team.field.label")}
            required
            maxLength={200}
          />
          <TextField
            control={control}
            name="placeHolder"
            label={t("team.field.placeHolder")}
            maxLength={200}
          />
          <SelectField
            control={control}
            name="fieldType"
            label={t("forms.templateField.fieldType")}
            placeholder={t("forms.templateField.fieldTypePlaceholder")}
            required
            options={Object.values(FieldType).map((type) => ({
              value: type,
              label: beautifyFieldType(t, type),
            }))}
          />
        </>
      )}
    </FormDialog>
  );
}
