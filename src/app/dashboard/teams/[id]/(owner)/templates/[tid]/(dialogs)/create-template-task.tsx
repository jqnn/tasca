import * as React from "react";
import { useTranslations } from "next-intl";
import type { TemplateTask } from "@prisma/client";
import { api } from "~/trpc/react";
import { completeCreate, FormDialog } from "~/components/forms/form-dialog";
import { TextField } from "~/components/forms/text-field";
import { createTemplateTaskFormSchema } from "~/components/forms/schemas";

export default function CreateTemplateTaskDialog({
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
  onCreate?: (template: TemplateTask) => void | null;
}) {
  const t = useTranslations();
  const createMutation = api.templateTask.create.useMutation();

  return (
    <FormDialog
      open={open}
      setOpen={setOpen}
      title={t("forms.templateTask.title")}
      description={t("forms.templateTask.description")}
      submitLabel={t("common.add")}
      schema={createTemplateTaskFormSchema}
      defaultValues={{ task: "", description: "" }}
      onSubmit={async (values, form) => {
        const task = await createMutation.mutateAsync({
          ...values,
          templateId: templateId,
          order: order,
        });
        form.reset();
        completeCreate(task, setOpen, onCreate);
      }}
    >
      {({ control }) => (
        <>
          <TextField
            control={control}
            name="task"
            label={t("forms.templateTask.task")}
            required
            maxLength={200}
          />
          <TextField
            control={control}
            name="description"
            label={t("common.description")}
            required
            maxLength={1000}
          />
        </>
      )}
    </FormDialog>
  );
}
