"use client";

import * as React from "react";
import { type ColumnDef } from "@tanstack/react-table";

import { api, type RouterOutputs } from "~/trpc/react";
import { DataTable } from "~/components/table/data-table";
import Spinner from "~/components/ui/spinner";
import { useRouter } from "next/navigation";
import { centeredColumn } from "~/components/table/table";
import TableActions from "~/components/table/table-actions";
import { DeleteDialog } from "~/components/dialogs/delete-dialog";
import { useSession } from "next-auth/react";
import { showErrorToast, showToast } from "~/lib/utils";
import { useTranslations } from "next-intl";

export default function TeamInvitesTable() {
  const t = useTranslations();
  const router = useRouter();
  const { data: session } = useSession();
  const [deleteId, setDeleteId] = React.useState<number | null>(null);
  const acceptMutation = api.teamInvites.accept.useMutation({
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

  if (!session) {
    router.push("/");
    return;
  }

  const { data, status } = api.teamInvites.findUsers.useQuery();

  if (status !== "success") {
    return <Spinner />;
  }

  // the invitee is not a member yet, so the team comes with the invite
  // (team.find is restricted to members)
  const columns: ColumnDef<
    RouterOutputs["teamInvites"]["findUsers"][number]
  >[] = [
    centeredColumn("team", t("common.team"), (team) => team.name),
    centeredColumn("sentAt", t("user.invite.receivedAt"), (value) =>
      value.toLocaleString(),
    ),
    TableActions(
      t("common.table.actions"),
      (value) => acceptMutation.mutate({ id: value }),
      (value) => setDeleteId(value),
    ),
  ];
  return (
    <DataTable data={data} columns={columns}>
      {deleteId && (
        <DeleteDialog
          open={true}
          setOpen={(value) => {
            if (value) return;
            setDeleteId(null);
          }}
          data={{ id: deleteId ?? 0 }}
          mutation={deleteMutation}
          onDelete={() => {
            console.log("TODO");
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
