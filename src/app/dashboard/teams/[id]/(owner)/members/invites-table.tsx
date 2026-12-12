"use client";

import * as React from "react";
import { type ColumnDef } from "@tanstack/react-table";

import { api, type RouterOutputs } from "~/trpc/react";
import { DataTable } from "~/components/table/data-table";
import Spinner from "~/components/ui/spinner";
import { useTeam } from "~/context/TeamProvider";
import { notFound } from "next/navigation";
import { centeredColumn } from "~/components/table/table";
import TableActions from "~/components/table/table-actions";
import { ConfirmDeleteDialog } from "~/components/dialogs/delete-dialog";
import InviteTeamMemberDialog from "~/app/dashboard/teams/[id]/(owner)/members/(dialogs)/invite-team-member";
import { useTranslations } from "next-intl";

type InviteRow = RouterOutputs["teamInvites"]["findTeams"][number];

export default function TeamInvitesTable() {
  const t = useTranslations();
  const team = useTeam();
  const teamId = team.team.id;
  const utils = api.useUtils();
  const { data, status } = api.teamInvites.findTeams.useQuery({
    id: teamId,
  });
  const [deleteId, setDeleteId] = React.useState<number | null>(null);
  const [showModal, setShowModal] = React.useState(false);

  const deleteMutation = api.teamInvites.delete.useMutation();

  const columns = React.useMemo<ColumnDef<InviteRow>[]>(
    () => [
      centeredColumn(
        "user",
        t("common.user"),
        (user) => user.displayName ?? user.userName,
      ),
      centeredColumn("sentAt", t("team.sentAt"), (value) =>
        value.toLocaleString(),
      ),
      TableActions(t("common.table.actions"), null, (value) =>
        setDeleteId(value),
      ),
    ],
    [t],
  );

  if (!team) {
    return notFound();
  }

  if (status !== "success") {
    return <Spinner />;
  }

  return (
    <DataTable
      data={data}
      columns={columns}
      buttonText={t("team.invite.text")}
      onButtonClick={() => setShowModal(true)}
    >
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
            utils.teamInvites.findTeams.setData({ id: teamId }, (old) =>
              old?.filter((item) => item.id !== deleteId),
            );
          }}
        />
      )}

      {showModal && (
        <InviteTeamMemberDialog
          open={showModal}
          setOpen={(value) => {
            setShowModal(value);
            if (!value) {
              void utils.teamInvites.findTeams.invalidate({ id: teamId });
            }
          }}
        />
      )}
    </DataTable>
  );
}
