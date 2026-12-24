import * as React from "react";
import { useTranslations } from "next-intl";
import { notFound } from "next/navigation";
import { keepPreviousData } from "@tanstack/react-query";
import { api } from "~/trpc/react";
import { useTeam } from "~/context/TeamProvider";
import { isConflictError } from "~/lib/errors";
import { showToast } from "~/lib/utils";
import { FormDialog } from "~/components/forms/form-dialog";
import { SearchField } from "~/components/forms/search-field";
import { inviteTeamMemberFormSchema } from "~/components/forms/schemas";

const MIN_QUERY_LENGTH = 2;

export default function InviteTeamMemberDialog({
  open,
  setOpen,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  const t = useTranslations();
  const team = useTeam();
  // Users are looked up on the server (user.search) instead of downloading
  // the whole user table; the input is debounced to limit requests.
  const [query, setQuery] = React.useState("");
  const [debouncedQuery, setDebouncedQuery] = React.useState("");
  React.useEffect(() => {
    const timeout = setTimeout(() => setDebouncedQuery(query), 250);
    return () => clearTimeout(timeout);
  }, [query]);
  const search = api.user.search.useQuery(
    { query: debouncedQuery },
    {
      enabled: debouncedQuery.length >= MIN_QUERY_LENGTH,
      placeholderData: keepPreviousData,
    },
  );
  const users = search.data;
  const existsMutation = api.teamMember.isMemberMutation.useMutation();
  const inviteMutation = api.teamInvites.create.useMutation();

  const items = React.useMemo(
    () =>
      (users ?? []).map((user) => ({
        id: user.id,
        name: user.displayName
          ? `${user.displayName} (${user.userName})`
          : user.userName,
      })),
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
        } catch (error) {
          if (!isConflictError(error)) throw error;
          form.setError("userId", {
            message: t("team.invite.already-invited"),
          });
          return;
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
          onQueryChange={setQuery}
          filter={false}
          status={
            search.isError
              ? "error"
              : // still typing, or the shown users belong to the last query
                query !== debouncedQuery ||
                  search.isPending ||
                  search.isPlaceholderData
                ? "loading"
                : "ready"
          }
          onRetry={() => void search.refetch()}
        />
      )}
    </FormDialog>
  );
}
