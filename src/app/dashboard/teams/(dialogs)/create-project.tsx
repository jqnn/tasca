import * as React from "react";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import type { Team } from "@prisma/client";
import { api } from "~/trpc/react";
import { completeCreate, FormDialog } from "~/components/forms/form-dialog";
import { TextField } from "~/components/forms/text-field";
import { createTeamFormSchema } from "~/components/forms/schemas";

export default function CreateTeamDialog({
  open,
  setOpen,
  onCreate,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  onCreate?: (team: Team) => void | null;
}) {
  const t = useTranslations();
  const { data: session } = useSession();
  const createMutation = api.team.create.useMutation();

  return (
    <FormDialog
      open={open}
      setOpen={setOpen}
      title={t("forms.team.title")}
      description={t("forms.team.description")}
      submitLabel={t("common.create")}
      schema={createTeamFormSchema}
      defaultValues={{ name: "", description: "" }}
      onSubmit={async (values) => {
        const team = await createMutation.mutateAsync({
          ...values,
          userId: session?.user?.id ?? "0",
        });
        if (!team) throw new Error("Team could not be created");
        completeCreate(team, setOpen, onCreate);
      }}
    >
      {({ control }) => (
        <>
          <TextField
            control={control}
            name="name"
            label={t("forms.team.name")}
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
