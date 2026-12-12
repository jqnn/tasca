"use client";

import * as React from "react";
import { type ColumnDef } from "@tanstack/react-table";

import { api, type RouterOutputs } from "~/trpc/react";
import { TeamRole } from "@prisma/client";
import { DataTable } from "~/components/table/data-table";
import Spinner from "~/components/ui/spinner";
import { useTeam } from "~/context/TeamProvider";
import { notFound } from "next/navigation";
import { IconTrash } from "@tabler/icons-react";
import { ConfirmDeleteDialog } from "~/components/dialogs/delete-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { beautifyTeamRole, showErrorToast, showToast } from "~/lib/utils";
import { isEnumValue } from "~/lib/enum";
import { useTranslations } from "next-intl";

type MemberRow = RouterOutputs["teamMember"]["findAll"][number];

export default function TeamMembersTable() {
  const t = useTranslations();
  const team = useTeam();
  const teamId = team.team.id;
  const utils = api.useUtils();
  const { data, status } = api.teamMember.findAll.useQuery({
    id: teamId,
  });
  const [deleteId, setDeleteId] = React.useState<number | null>(null);

  const { mutate: updateRole } = api.teamMember.updateRole.useMutation({
    onMutate: (variables) => {
      showToast(
        t("team.update-member-role.loading.title"),
        t("team.update-member-role.loading.message"),
      );
      utils.teamMember.findAll.setData({ id: variables.teamId }, (old) =>
        old?.map((member) =>
          member.userId === variables.userId
            ? { ...member, role: variables.role }
            : member,
        ),
      );
    },
    onSuccess: () => {
      showToast(
        t("team.update-member-role.success.title"),
        t("team.update-member-role.success.message"),
      );
    },
    onError: (_error, variables) => {
      showErrorToast(t);
      void utils.teamMember.findAll.invalidate({ id: variables.teamId });
    },
  });
  const removeMutation = api.teamMember.remove.useMutation();

  const columns = React.useMemo<ColumnDef<MemberRow>[]>(
    () => [
      {
        accessorKey: "userId",
        header: () => <div className="text-center">{t("common.user")}</div>,
        cell: ({ row }) => (
          <div className={"text-center"}>
            {row.original.user.displayName ?? row.original.user.userName}
          </div>
        ),
      },
      {
        accessorKey: "role",
        header: () => <div className="text-center">{t("common.role")}</div>,
        cell: ({ row }) => {
          if (row.original.role == "OWNER") {
            return (
              <div className={"text-center"}>
                {beautifyTeamRole(t, row.original.role)}
              </div>
            );
          }

          return (
            <div className={"flex flex-row justify-center gap-2"}>
              <Select
                value={row.original.role}
                onValueChange={(value) => {
                  if (!isEnumValue(TeamRole, value)) return;
                  updateRole({
                    userId: row.original.userId,
                    teamId: row.original.teamId,
                    role: value,
                  });
                }}
              >
                <SelectTrigger className="w-1/2">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.values(TeamRole).map((role) => {
                    if (role == "OWNER") return;
                    return (
                      <SelectItem key={role} value={role}>
                        {beautifyTeamRole(t, role)}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
          );
        },
      },
      {
        accessorKey: "joinedAt",
        header: () => <div className="text-center">{t("team.joinedAt")}</div>,
        cell: ({ row }) => (
          <div className="text-center">
            {row.original.joinedAt.toLocaleString()}
          </div>
        ),
      },
      {
        accessorKey: "actions",
        header: () => (
          <div className={"text-center"}>{t("common.table.actions")}</div>
        ),
        cell: ({ row }) => {
          const original = row.original;
          const isDisabled = original.role == "OWNER";
          const disabledStyle = isDisabled ? "text-muted" : "";

          return (
            <div className={"flex flex-row justify-center gap-2"}>
              <IconTrash
                className={`hover:cursor-pointer ${disabledStyle}`}
                onClick={() => {
                  if (isDisabled) return;
                  setDeleteId(original.userId);
                }}
              />
            </div>
          );
        },
      },
    ],
    [t, updateRole],
  );

  if (!team) {
    return notFound();
  }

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
          data={{ userId: deleteId, teamId: teamId }}
          mutation={removeMutation}
          onDelete={() => {
            utils.teamMember.findAll.setData({ id: teamId }, (old) =>
              old?.filter((member) => member.userId !== deleteId),
            );
          }}
        />
      )}
    </DataTable>
  );
}
