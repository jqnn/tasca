import * as React from "react";
import { useTranslations } from "next-intl";
import { notFound } from "next/navigation";
import type { InstanceTemplate } from "@prisma/client";
import { api } from "~/trpc/react";
import { useTeam } from "~/context/TeamProvider";
import { completeCreate, FormDialog } from "~/components/forms/form-dialog";
import { SelectField } from "~/components/forms/select-field";
import { MemberSelectField } from "~/components/forms/member-select-field";
import { DateField } from "~/components/forms/date-field";
import { createProcessFormSchema } from "~/components/forms/schemas";

export default function CreateTaskByTemplateDialog({
  open,
  setOpen,
  onCreate,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  onCreate?: (template: InstanceTemplate) => void | null;
}) {
  const t = useTranslations();
  const team = useTeam();
  const createMutation = api.instance.create.useMutation();
  const templates = api.template.findAll.useQuery(
    { teamId: team?.team.id ?? 0 },
    { enabled: !!team },
  );

  if (!team) {
    return notFound();
  }

  return (
    <FormDialog
      open={open}
      setOpen={setOpen}
      title={t("forms.process.title")}
      description={t("forms.process.description")}
      submitLabel={t("common.create")}
      schema={createProcessFormSchema}
      defaultValues={{ templateId: "", assigneeId: "none", dueDate: "" }}
      submitDisabled={!templates.data}
      onSubmit={async (values) => {
        const instance = await createMutation.mutateAsync({
          teamId: team.team.id,
          templateId: values.templateId,
          assigneeId: values.assigneeId,
          dueDate: values.dueDate,
        });
        if (!instance) throw new Error("Process could not be created");
        completeCreate(instance, setOpen, onCreate);
      }}
    >
      {({ control }) => (
        <>
          <SelectField
            control={control}
            name="templateId"
            label={t("forms.process.template")}
            placeholder={t("forms.process.templatePlaceholder")}
            required
            query={templates}
            options={(templates.data ?? []).map((template) => ({
              value: template.id.toString(),
              label: template.name,
            }))}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <MemberSelectField
              control={control}
              name="assigneeId"
              label={t("forms.process.assignee")}
              teamId={team.team.id}
            />
            <DateField
              control={control}
              name="dueDate"
              label={t("forms.process.dueDate")}
            />
          </div>
        </>
      )}
    </FormDialog>
  );
}
