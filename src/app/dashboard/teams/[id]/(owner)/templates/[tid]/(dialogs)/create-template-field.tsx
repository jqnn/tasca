import * as React from "react";
import { useTranslations } from "next-intl";
import { beautifyFieldType } from "~/lib/utils";
import { FieldType, type TemplateField } from "@prisma/client";
import { api } from "~/trpc/react";
import { completeCreate, FormDialog } from "~/components/forms/form-dialog";
import { TextField } from "~/components/forms/text-field";
import { SelectField } from "~/components/forms/select-field";
import { TextareaField } from "~/components/forms/textarea-field";
import { CheckboxField } from "~/components/forms/checkbox-field";
import { ValueField } from "~/components/forms/value-field";
import {
  createTemplateFieldFormSchema,
  splitOptions,
  type TemplateFieldFormInput,
} from "~/components/forms/schemas";
import { stringList } from "~/lib/process-fields";
import { LABEL_MAX, PLACEHOLDER_MAX } from "~/lib/validators/limits";

/**
 * Creates a template field, or edits `field` when given. Choice lists get
 * their choices one per line.
 */
export default function CreateTemplateFieldDialog({
  templateId,
  order,
  field,
  open,
  setOpen,
  onCreate,
}: {
  templateId: number;
  order: number;
  field?: TemplateField | null;
  open: boolean;
  setOpen: (open: boolean) => void;
  onCreate?: (field: TemplateField) => void | null;
}) {
  const t = useTranslations();
  const createMutation = api.templateField.create.useMutation();
  const updateMutation = api.templateField.update.useMutation();
  const editing = !!field;

  const defaultValues: TemplateFieldFormInput = field
    ? {
        label: field.label,
        placeHolder: field.placeHolder ?? "",
        fieldType: field.fieldType,
        options: stringList(field.options).join("\n"),
        required: field.required,
        defaultValue: field.defaultValue ?? "",
      }
    : {
        label: "",
        placeHolder: "",
        fieldType: FieldType.TEXT,
        options: "",
        required: true,
        defaultValue: "",
      };

  return (
    <FormDialog
      open={open}
      setOpen={setOpen}
      title={
        editing
          ? t("forms.templateField.editTitle")
          : t("forms.templateField.title")
      }
      description={
        editing
          ? t("forms.templateField.editDescription")
          : t("forms.templateField.description")
      }
      submitLabel={editing ? t("common.save") : t("common.add")}
      schema={createTemplateFieldFormSchema}
      defaultValues={defaultValues}
      onSubmit={async (values) => {
        const saved = field
          ? await updateMutation.mutateAsync({ ...values, id: field.id })
          : await createMutation.mutateAsync({
              ...values,
              templateId,
              order,
            });
        completeCreate(saved, setOpen, onCreate);
      }}
    >
      {({ control, watch, setValue }) => (
        <>
          <TextField
            control={control}
            name="label"
            label={t("team.field.label")}
            required
            maxLength={LABEL_MAX}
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
            // a text is no date, and a date no choice
            onValueChange={() => setValue("defaultValue", "")}
          />
          {watch("fieldType") === FieldType.SELECT && (
            <TextareaField
              control={control}
              name="options"
              label={t("forms.templateField.options")}
              description={t("forms.templateField.optionsHint")}
              placeholder={t("forms.templateField.optionsPlaceholder")}
              required
              className="min-h-24"
            />
          )}
          {watch("fieldType") !== FieldType.DATE && (
            <TextField
              control={control}
              name="placeHolder"
              label={t("team.field.placeHolder")}
              maxLength={PLACEHOLDER_MAX}
            />
          )}
          <ValueField
            control={control}
            name="defaultValue"
            label={t("forms.templateField.defaultValue")}
            description={t("forms.templateField.defaultValueHint")}
            fieldType={watch("fieldType")}
            options={[...new Set(splitOptions(watch("options")))]}
            noneLabel={t("forms.templateField.noDefaultValue")}
          />
          <CheckboxField
            control={control}
            name="required"
            label={t("forms.templateField.required")}
            description={t("forms.templateField.requiredHint")}
          />
        </>
      )}
    </FormDialog>
  );
}
