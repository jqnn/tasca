import * as React from "react";
import { useTranslations } from "next-intl";
import type { ProjectTask } from "@prisma/client";
import { api } from "~/trpc/react";
import { completeCreate, FormDialog } from "~/components/forms/form-dialog";
import { projectTaskFormSchema } from "~/components/forms/schemas";
import { firstStatus } from "~/lib/project-status";
import { ProjectTaskFields } from "~/app/dashboard/teams/[id]/(users)/projects/[pid]/task-fields";
import type {
  Members,
  ProjectStatusRow,
} from "~/app/dashboard/teams/[id]/(users)/projects/[pid]/types";

export default function CreateProjectTaskDialog({
  open,
  setOpen,
  onCreate,
  projectId,
  statuses,
  members,
  initialStatusId,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  onCreate?: (projectTask: ProjectTask) => void | null;
  projectId: number;
  statuses: ProjectStatusRow[];
  members: Members | undefined;
  /** Preselected status, e.g. the one the list is filtered by. */
  initialStatusId?: number;
}) {
  const t = useTranslations();
  const createMutation = api.teamProjects.createTask.useMutation();
  const defaultStatus =
    initialStatusId ?? (firstStatus(statuses, false) ?? statuses[0])?.id;

  return (
    <FormDialog
      open={open}
      setOpen={setOpen}
      title={t("forms.projectTask.title")}
      description={t("forms.projectTask.description")}
      submitLabel={t("common.create")}
      schema={projectTaskFormSchema}
      contentClassName="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg"
      defaultValues={{
        task: "",
        description: "",
        statusId: defaultStatus ? String(defaultStatus) : "",
        editorId: "none",
        dueDate: "",
      }}
      onSubmit={async (values) => {
        const task = await createMutation.mutateAsync({
          ...values,
          projectId,
        });
        completeCreate(task, setOpen, onCreate);
      }}
    >
      {({ control }) => (
        <ProjectTaskFields
          control={control}
          statuses={statuses}
          members={members}
        />
      )}
    </FormDialog>
  );
}
