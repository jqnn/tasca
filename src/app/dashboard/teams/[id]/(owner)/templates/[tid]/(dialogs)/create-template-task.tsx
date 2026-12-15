import * as React from "react";
import { useTranslations } from "next-intl";
import type { TemplateField, TemplateTask } from "@prisma/client";
import { api } from "~/trpc/react";
import { completeCreate, FormDialog } from "~/components/forms/form-dialog";
import { TextField } from "~/components/forms/text-field";
import { SelectField } from "~/components/forms/select-field";
import {
  createTemplateTaskFormSchema,
  type TemplateTaskFormInput,
} from "~/components/forms/schemas";
import { Checkbox } from "~/components/ui/checkbox";
import {
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "~/components/ui/form";
import { stringList } from "~/lib/process-fields";
import { TASK_MAX } from "~/lib/validators/limits";

/**
 * Creates a template step, or edits `task` when given. A step can depend on
 * a choice-list field of the template: it then only applies to processes
 * whose field holds one of the ticked values.
 */
export default function CreateTemplateTaskDialog({
  templateId,
  order,
  task,
  fields,
  open,
  setOpen,
  onCreate,
}: {
  templateId: number;
  order: number;
  task?: TemplateTask | null;
  /** The template's fields; choice lists can be conditions. */
  fields: TemplateField[];
  open: boolean;
  setOpen: (open: boolean) => void;
  onCreate?: (task: TemplateTask) => void | null;
}) {
  const t = useTranslations();
  const createMutation = api.templateTask.create.useMutation();
  const updateMutation = api.templateTask.update.useMutation();
  const editing = !!task;
  const choiceFields = fields
    .filter((field) => field.fieldType === "SELECT")
    .sort((a, b) => a.order - b.order);

  const defaultValues: TemplateTaskFormInput = {
    task: task?.task ?? "",
    description: task?.description ?? "",
    conditionFieldId:
      task?.conditionFieldId != null ? String(task.conditionFieldId) : "none",
    conditionValues: stringList(task?.conditionValues),
  };

  return (
    <FormDialog
      open={open}
      setOpen={setOpen}
      title={
        editing
          ? t("forms.templateTask.editTitle")
          : t("forms.templateTask.title")
      }
      description={
        editing
          ? t("forms.templateTask.editDescription")
          : t("forms.templateTask.description")
      }
      submitLabel={editing ? t("common.save") : t("common.add")}
      schema={createTemplateTaskFormSchema}
      defaultValues={defaultValues}
      onSubmit={async (values, form) => {
        const saved = task
          ? await updateMutation.mutateAsync({ ...values, id: task.id })
          : await createMutation.mutateAsync({
              ...values,
              templateId,
              order,
            });
        if (!task) form.reset();
        completeCreate(saved, setOpen, onCreate);
      }}
    >
      {({ control, watch, setValue }) => {
        const fieldId = watch("conditionFieldId");
        const conditionField = choiceFields.find(
          (field) => String(field.id) === fieldId,
        );
        return (
          <>
            <TextField
              control={control}
              name="task"
              label={t("forms.templateTask.task")}
              required
              maxLength={TASK_MAX}
            />
            <TextField
              control={control}
              name="description"
              label={t("common.description")}
              required
              maxLength={1000}
            />
            {choiceFields.length === 0 ? (
              <p className="text-muted-foreground text-xs">
                {t("forms.templateTask.noChoiceFields")}
              </p>
            ) : (
              <SelectField
                control={control}
                name="conditionFieldId"
                label={t("forms.templateTask.condition")}
                description={t("forms.templateTask.conditionHint")}
                options={[
                  {
                    value: "none",
                    label: t("forms.templateTask.conditionAlways"),
                  },
                  ...choiceFields.map((field) => ({
                    value: String(field.id),
                    label: t("forms.templateTask.conditionField", {
                      field: field.label,
                    }),
                  })),
                ]}
                onValueChange={() => setValue("conditionValues", [])}
              />
            )}
            {conditionField && (
              <FormField
                control={control}
                name="conditionValues"
                render={({ field }) => {
                  const selected = field.value ?? [];
                  return (
                    <FormItem className="gap-1.5">
                      <FormLabel>
                        {t("forms.templateTask.conditionValues")}
                      </FormLabel>
                      <div className="flex flex-col gap-2 rounded-md border p-3">
                        {stringList(conditionField.options).map((option) => {
                          const id = `condition-${option}`;
                          return (
                            <label
                              key={option}
                              htmlFor={id}
                              className="flex cursor-pointer items-center gap-2 text-sm"
                            >
                              <Checkbox
                                id={id}
                                checked={selected.includes(option)}
                                onCheckedChange={(checked) =>
                                  field.onChange(
                                    checked === true
                                      ? [...selected, option]
                                      : selected.filter(
                                          (value) => value !== option,
                                        ),
                                  )
                                }
                              />
                              {option}
                            </label>
                          );
                        })}
                      </div>
                      <FormDescription className="text-xs">
                        {t("forms.templateTask.pickValue")}
                      </FormDescription>
                      <FormMessage className="text-xs" />
                    </FormItem>
                  );
                }}
              />
            )}
          </>
        );
      }}
    </FormDialog>
  );
}
