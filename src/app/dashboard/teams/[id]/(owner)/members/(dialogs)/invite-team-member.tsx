import * as React from "react";
import { useTranslations } from "next-intl";
import { notFound } from "next/navigation";
import { api } from "~/trpc/react";
import { useTeam } from "~/context/TeamProvider";
import { showToast } from "~/lib/utils";
import { FormDialog, FormSubmitError } from "~/components/forms/form-dialog";
import { SearchField } from "~/components/forms/search-field";
import { inviteTeamMemberFormSchema } from "~/components/forms/schemas";

export default function InviteTeamMemberDialog({
  open,
  setOpen,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  const t = useTranslations();
  const team = useTeam();
  const { data: users, status } = api.user.findAll.useQuery();
  const existsMutation = api.teamMember.isMemberMutation.useMutation();
  const inviteMutation = api.teamInvites.create.useMutation();

  const items = React.useMemo(
    () => (users ?? []).map((user) => ({ id: user.id, name: user.userName })),
    [users],
  );

  if (!team) {
    return notFound();
  }

  return (
    <FormDialog
      open={open}
      setOpen={setOpen}
      title={t("forms.invite.title")}
      description={t("forms.invite.description")}
      submitLabel={t("team.invite.text")}
      schema={inviteTeamMemberFormSchema}
      defaultValues={{}}
      submitDisabled={status !== "success"}
      onSubmit={async ({ userId }, form) => {
        const isMember = await existsMutation.mutateAsync({
          userId: userId,
          teamId: team.team.id,
        });
        if (isMember) {
          form.setError("userId", { message: t("team.invite.already-joined") });
          return;
        }

        try {
          await inviteMutation.mutateAsync({
            userId: userId,
            teamId: team.team.id,
          });
        } catch {
          throw new FormSubmitError(t("team.invite.already-invited"));
        }

        showToast(t("team.invite.sent.title"), t("team.invite.sent.message"));
      }}
    >
      {({ control }) => (
        <SearchField
          control={control}
          name="userId"
          label={t("forms.invite.user")}
          required
          items={items}
        />
      )}
    </FormDialog>
  );
}
