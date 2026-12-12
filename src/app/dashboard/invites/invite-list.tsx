"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { IconMailOpened } from "@tabler/icons-react";

import { api } from "~/trpc/react";
import { Button } from "~/components/ui/button";
import { ConfirmDeleteDialog } from "~/components/dialogs/delete-dialog";
import { EmptyState } from "~/components/ui/empty-state";
import { PageHeader } from "~/components/ui/site-header";
import { ListSkeleton } from "~/components/list-toolbar";
import { showErrorToast, showToast } from "~/lib/utils";

export default function TeamInvitesTable() {
  const t = useTranslations();
  const format = useFormatter();
  const router = useRouter();
  const utils = api.useUtils();
  const [declineId, setDeclineId] = React.useState<number | null>(null);
  const { mutate: acceptInvite, variables: accepting } =
    api.teamInvites.accept.useMutation({
      onSuccess: (data) => {
        if (!data) {
          showErrorToast(t);
          return;
        }

        showToast(
          t("user.invite.accepted.title"),
          t("user.invite.accepted.message"),
        );
        router.push(`/dashboard/teams/${data.teamId}/processes`);
      },
      onError: () => {
        showErrorToast(t);
      },
    });
  const deleteMutation = api.teamInvites.delete.useMutation();

  // the invitee is not a member yet, so the team comes with the invite
  // (team.find is restricted to members)
  const { data, status } = api.teamInvites.findUsers.useQuery();

  return (
    <div className="w-full">
      <PageHeader
        title={t("common.sidebar.invites")}
        description={t("user.invite.description")}
      />

      {status !== "success" ? (
        <ListSkeleton rows={2} />
      ) : data.length === 0 ? (
        <EmptyState
          icon={<IconMailOpened />}
          title={t("user.invite.empty.title")}
          description={t("user.invite.empty.description")}
        />
      ) : (
        <ul className="divide-y overflow-hidden rounded-lg border">
          {data.map((invite) => (
            <li
              key={invite.id}
              className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3.5"
            >
              <div className="min-w-0 flex-1 basis-48">
                <p className="truncate font-medium">{invite.team.name}</p>
                <p className="text-muted-foreground text-sm">
                  {t("user.invite.receivedOn", {
                    date: format.dateTime(invite.sentAt, {
                      dateStyle: "medium",
                    }),
                  })}
                </p>
              </div>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => setDeclineId(invite.id)}>
                  {t("user.invite.decline")}
                </Button>
                <Button
                  onClick={() => acceptInvite({ id: invite.id })}
                  disabled={accepting?.id === invite.id}
                >
                  {t("user.invite.join")}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {declineId !== null && (
        <ConfirmDeleteDialog
          open={true}
          setOpen={(value) => {
            if (value) return;
            setDeclineId(null);
          }}
          data={{ id: declineId }}
          mutation={deleteMutation}
          confirmLabel={t("user.invite.decline")}
          onDelete={() => {
            void utils.teamInvites.findUsers.invalidate();
          }}
          mutationMessages={{
            loading: "user.invite.reject",
            success: "user.invite.rejected",
          }}
        />
      )}
    </div>
  );
}
