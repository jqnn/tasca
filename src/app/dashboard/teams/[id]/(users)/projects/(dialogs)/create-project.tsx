import * as React from "react";
import { useTranslations } from "next-intl";
import { notFound } from "next/navigation";
import type { Project } from "@prisma/client";
import { api } from "~/trpc/react";
import { useTeam } from "~/context/TeamProvider";
import { completeCreate, FormDialog } from "~/components/forms/form-dialog";
import { TextField } from "~/components/forms/text-field";
import { SelectField } from "~/components/forms/select-field";
import { createProjectFormSchema } from "~/components/forms/schemas";

export default function CreateProjectDialog({
  open,
  setOpen,
  onCreate,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  onCreate?: (project: Project) => void | null;
}) {
  const t = useTranslations();
  const team = useTeam();
  const createMutation = api.teamProjects.create.useMutation();
  const templates = api.template.findAll.useQuery(
    { teamId: team.team.id },
    { enabled: open },
  );

  if (!team) {
    return notFound();
  }

  return (
    <FormDialog
      open={open}
      setOpen={setOpen}
      title={t("forms.project.title")}
      description={t("forms.project.description")}
      submitLabel={t("common.create")}
      schema={createProjectFormSchema}
      defaultValues={{ name: "", description: "", templateId: "none" }}
      onSubmit={async (values) => {
        const project = await createMutation.mutateAsync({
          ...values,
          teamId: team.team.id,
        });
        if (!project) throw new Error("Project could not be created");
        completeCreate(project, setOpen, onCreate);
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
            name="templateId"
            label={t("forms.project.template")}
            description={t("forms.project.templateHint")}
            loading={templates.status === "pending"}
            options={[
              { value: "none", label: t("forms.project.noTemplate") },
              ...(templates.data ?? []).map((template) => ({
                value: String(template.id),
                label: template.name,
              })),
            ]}
          />
        </>
      )}
    </FormDialog>
  );
}
