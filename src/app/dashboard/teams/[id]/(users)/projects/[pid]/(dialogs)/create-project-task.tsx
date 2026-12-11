import * as React from "react";
import { useTranslations } from "next-intl";
import { notFound } from "next/navigation";
import type { ProjectTask } from "@prisma/client";
import { api } from "~/trpc/react";
import { useTeam } from "~/context/TeamProvider";
import { completeCreate, FormDialog } from "~/components/forms/form-dialog";
import { TextField } from "~/components/forms/text-field";
import { createProjectTaskFormSchema } from "~/components/forms/schemas";

export default function CreateProjectTaskDialog({
  open,
  setOpen,
  onCreate,
  projectId,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  onCreate?: (projectTask: ProjectTask) => void | null;
  projectId: number;
}) {
  const t = useTranslations();
  const team = useTeam();
  const createMutation = api.teamProjects.createTask.useMutation();

  if (!team) {
    return notFound();
  }

  return (
    <FormDialog
      open={open}
      setOpen={setOpen}
      title={t("forms.projectTask.title")}
      description={t("forms.projectTask.description")}
      submitLabel={t("common.create")}
      schema={createProjectTaskFormSchema}
      defaultValues={{ task: "", description: "" }}
      onSubmit={async (values) => {
        const task = await createMutation.mutateAsync({
          ...values,
          projectId: projectId,
        });
        if (!task) throw new Error("Project task could not be created");
        completeCreate(task, setOpen, onCreate);
      }}
    >
      {({ control }) => (
        <>
          <TextField
            control={control}
            name="task"
            label={t("forms.projectTask.task")}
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
