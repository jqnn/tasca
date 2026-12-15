import * as React from "react";
import { useTranslations } from "next-intl";
import { notFound } from "next/navigation";
import type { InstanceTemplate } from "@prisma/client";
import { api } from "~/trpc/react";
import { useTeam } from "~/context/TeamProvider";
import { completeCreate, FormDialog } from "~/components/forms/form-dialog";
import { SelectField } from "~/components/forms/select-field";
import { DateField } from "~/components/forms/date-field";
import { personName } from "~/components/instance/process-people";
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
  const { data: templates, status } = api.template.findAll.useQuery(
    { teamId: team?.team.id ?? 0 },
    { enabled: !!team },
  );
  const { data: members } = api.teamMember.findAll.useQuery(
    { id: team?.team.id ?? 0 },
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
      submitDisabled={status !== "success"}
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
            loading={status === "pending"}
            options={(templates ?? []).map((template) => ({
              value: template.id.toString(),
              label: template.name,
            }))}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              control={control}
              name="assigneeId"
              label={t("forms.process.assignee")}
              loading={!members}
              options={[
                { value: "none", label: t("team.process.unassigned") },
                ...(members ?? []).map((member) => ({
                  value: String(member.userId),
                  label: personName(member.user),
                })),
              ]}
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
