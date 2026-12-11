import * as React from "react";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import { notFound } from "next/navigation";
import type { Project } from "@prisma/client";
import { api } from "~/trpc/react";
import { useTeam } from "~/context/TeamProvider";
import { completeCreate, FormDialog } from "~/components/forms/form-dialog";
import { TextField } from "~/components/forms/text-field";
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
  const { data: session } = useSession();
  const createMutation = api.teamProjects.create.useMutation();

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
      defaultValues={{ name: "", description: "" }}
      onSubmit={async (values) => {
        const project = await createMutation.mutateAsync({
          ...values,
          teamId: team.team.id,
          userId: session?.user?.id ?? "0",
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
        </>
      )}
    </FormDialog>
  );
}
