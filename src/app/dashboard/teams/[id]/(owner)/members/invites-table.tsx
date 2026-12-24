"use client";

import * as React from "react";
import { type ColumnDef } from "@tanstack/react-table";

import { api, type RouterOutputs } from "~/trpc/react";
import { DataTable } from "~/components/table/data-table";
import { IconMailForward } from "@tabler/icons-react";
import { useTeam } from "~/context/TeamProvider";
import { notFound } from "next/navigation";
import { textColumn } from "~/components/table/table";
import TableActions from "~/components/table/table-actions";
import { ConfirmDeleteDialog } from "~/components/dialogs/delete-dialog";
import InviteTeamMemberDialog from "~/app/dashboard/teams/[id]/(owner)/members/(dialogs)/invite-team-member";
import { useFormatter, useTranslations } from "next-intl";

type InviteRow = RouterOutputs["teamInvites"]["findTeams"][number];

export default function TeamInvitesTable() {
  const t = useTranslations();
  const format = useFormatter();
  const team = useTeam();
  const teamId = team.team.id;
  const utils = api.useUtils();
  const invites = api.teamInvites.findTeams.useQuery({
    id: teamId,
  });
  const [deleteId, setDeleteId] = React.useState<number | null>(null);
  const [showModal, setShowModal] = React.useState(false);

  const deleteMutation = api.teamInvites.delete.useMutation();

  const columns = React.useMemo<ColumnDef<InviteRow>[]>(
    () => [
      textColumn(
        "user",
        t("common.user"),
        (user) => user.displayName ?? user.userName,
      ),
      textColumn("sentAt", t("team.sentAt"), (value) =>
        format.dateTime(value, { dateStyle: "medium", timeStyle: "short" }),
      ),
      TableActions(t("common.table.actions"), null, (value) =>
        setDeleteId(value),
      ),
    ],
    [t, format],
  );

  if (!team) {
    return notFound();
  }

  return (
    <DataTable
      data={invites.data}
      query={invites}
      errorTitle={t("team.loadError.invites")}
      empty={{
        icon: <IconMailForward />,
        title: t("team.invite.empty.title"),
        description: t("team.invite.empty.description"),
      }}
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
