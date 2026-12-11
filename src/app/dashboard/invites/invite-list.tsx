"use client";

import * as React from "react";
import { type ColumnDef } from "@tanstack/react-table";

import { api, type RouterOutputs } from "~/trpc/react";
import { DataTable } from "~/components/table/data-table";
import Spinner from "~/components/ui/spinner";
import { useRouter } from "next/navigation";
import { centeredColumn } from "~/components/table/table";
import TableActions from "~/components/table/table-actions";
import { ConfirmDeleteDialog } from "~/components/dialogs/delete-dialog";
import { useSession } from "next-auth/react";
import { showErrorToast, showToast } from "~/lib/utils";
import { useTranslations } from "next-intl";

type InviteRow = RouterOutputs["teamInvites"]["findUsers"][number];

export default function TeamInvitesTable() {
  const t = useTranslations();
  const router = useRouter();
  const utils = api.useUtils();
  const { data: session } = useSession();
  const userId = session?.user?.id;
  const [deleteId, setDeleteId] = React.useState<number | null>(null);
  const { mutate: acceptInvite } = api.teamInvites.accept.useMutation({
    onMutate: () => {
      showToast(t("user.invite.accept.title"), t("user.invite.accept.message"));
    },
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

  const { data, status } = api.teamInvites.findUsers.useQuery(
    { id: userId ?? "" },
    { enabled: !!userId },
  );

  const columns = React.useMemo<ColumnDef<InviteRow>[]>(
    () => [
      centeredColumn("team", t("common.team"), (team) => team.name),
      centeredColumn("sentAt", t("user.invite.receivedAt"), (value) =>
        value.toLocaleString(),
      ),
      TableActions(
        t("common.table.actions"),
        (value) => acceptInvite({ id: value }),
        (value) => setDeleteId(value),
      ),
    ],
    [t, acceptInvite],
  );

  if (status !== "success") {
    return <Spinner />;
  }

  return (
    <DataTable data={data} columns={columns}>
      {deleteId !== null && (
        <ConfirmDeleteDialog
          open={true}
          setOpen={(value) => {
            if (value) return;
            setDeleteId(null);
          }}
          data={{ id: deleteId }}
          mutation={deleteMutation}
          onDelete={() => {
            void utils.teamInvites.findUsers.invalidate();
          }}
          mutationMessages={{
            loading: "user.invite.reject",
            success: "user.invite.rejected",
          }}
        />
      )}
    </DataTable>
  );
}
