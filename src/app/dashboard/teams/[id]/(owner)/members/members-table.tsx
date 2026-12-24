"use client";

import * as React from "react";
import { type ColumnDef } from "@tanstack/react-table";

import { api, type RouterOutputs } from "~/trpc/react";
import { TeamRole } from "@prisma/client";
import { DataTable } from "~/components/table/data-table";
import { CellText } from "~/components/table/table";
import { useTeam } from "~/context/TeamProvider";
import { notFound } from "next/navigation";
import { IconTrash, IconUsers } from "@tabler/icons-react";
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
import { useFormatter, useTranslations } from "next-intl";
import { Button } from "~/components/ui/button";

type MemberRow = RouterOutputs["teamMember"]["findAll"][number];

export default function TeamMembersTable() {
  const t = useTranslations();
  const format = useFormatter();
  const team = useTeam();
  const teamId = team.team.id;
  const utils = api.useUtils();
  const members = api.teamMember.findAll.useQuery({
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
    onError: (error, variables) => {
      showErrorToast(t, error);
      void utils.teamMember.findAll.invalidate({ id: variables.teamId });
    },
  });
  const removeMutation = api.teamMember.remove.useMutation();

  const columns = React.useMemo<ColumnDef<MemberRow>[]>(
    () => [
      {
        accessorKey: "userId",
        header: () => <div>{t("common.user")}</div>,
        cell: ({ row }) => (
          <CellText className="font-medium">
            {row.original.user.displayName ?? row.original.user.userName}
          </CellText>
        ),
      },
      {
        accessorKey: "role",
        header: () => <div>{t("common.role")}</div>,
        cell: ({ row }) => {
          if (row.original.role == "OWNER") {
            return <div>{beautifyTeamRole(t, row.original.role)}</div>;
          }

          return (
            <div>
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
                <SelectTrigger
                  size="sm"
                  className="w-40"
                  aria-label={t("common.role")}
                >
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
        header: () => <div>{t("team.joinedAt")}</div>,
        cell: ({ row }) => (
          <div className="text-muted-foreground tabular-nums">
            {format.dateTime(row.original.joinedAt, {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </div>
        ),
      },
      {
        accessorKey: "actions",
        header: () => (
          <span className="sr-only">{t("common.table.actions")}</span>
        ),
        cell: ({ row }) => {
          const original = row.original;
          const label = t("components.tableActions.removeMember");

          return (
            <div className="flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={label}
                title={label}
                disabled={original.role == "OWNER"}
                onClick={() => setDeleteId(original.userId)}
              >
                <IconTrash aria-hidden="true" />
              </Button>
            </div>
          );
        },
      },
    ],
    [t, format, updateRole],
  );

  if (!team) {
    return notFound();
  }

  return (
    <DataTable
      data={members.data}
      query={members}
      errorTitle={t("team.loadError.members")}
      columns={columns}
      // a team always has its owner; only for completeness
      empty={{
        icon: <IconUsers />,
        title: t("team.navigation.members"),
        description: t("team.members.description"),
      }}
    >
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
