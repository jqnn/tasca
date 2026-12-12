"use client";

import * as React from "react";
import { type ColumnDef } from "@tanstack/react-table";

import { api, type RouterOutputs } from "~/trpc/react";
import { Role } from "@prisma/client";
import { DataTable } from "~/components/table/data-table";
import CreateUserDialog from "~/app/dashboard/(admin)/users/(dialogs)/create-user";
import { ConfirmDeleteDialog } from "~/components/dialogs/delete-dialog";
import { centeredColumn, centeredDataColumn } from "~/components/table/table";
import TableActions from "~/components/table/table-actions";
import { beautifyRole, showErrorToast, showToast } from "~/lib/utils";
import { isEnumValue } from "~/lib/enum";
import Spinner from "~/components/ui/spinner";
import { useTranslations } from "next-intl";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";

type UserRow = RouterOutputs["user"]["findAll"][number];

export default function UsersTable() {
  const t = useTranslations();
  const utils = api.useUtils();
  const [createOpen, setCreateOpen] = React.useState<boolean>(false);
  const [deleteId, setDeleteId] = React.useState<number | null>(null);

  const { data, status } = api.user.findAll.useQuery();

  const { mutate: updateRole } = api.user.updateRole.useMutation({
    onMutate: (variables) => {
      showToast(
        t("user.update.role.loading.title"),
        t("user.update.role.loading.message"),
      );
      utils.user.findAll.setData(undefined, (old) =>
        old?.map((user) =>
          user.id === variables.id ? { ...user, role: variables.role } : user,
        ),
      );
    },
    onSuccess: () => {
      showToast(
        t("user.update.role.success.title"),
        t("user.update.role.success.message"),
      );
    },
    onError: () => {
      showErrorToast(t);
      void utils.user.findAll.invalidate();
    },
  });
  const deleteMutation = api.user.delete.useMutation();

  const columns = React.useMemo<ColumnDef<UserRow>[]>(
    () => [
      centeredColumn("userName", t("user.userName")),
      centeredColumn("displayName", t("user.displayName")),
      centeredDataColumn(t("common.role"), (user) => {
        if (user.userName == "admin") {
          return beautifyRole(t, user.role);
        }

        return (
          <div className={"flex flex-row justify-center gap-2"}>
            <Select
              value={user.role}
              onValueChange={(value) => {
                if (!isEnumValue(Role, value)) return;
                updateRole({
                  id: user.id,
                  role: value,
                });
              }}
            >
              <SelectTrigger className="w-1/2">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.values(Role).map((role) => {
                  return (
                    <SelectItem key={role} value={role}>
                      {beautifyRole(t, role)}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>
        );
      }),
      centeredColumn("createdAt", t("common.createdAt"), (value) =>
        value.toLocaleString(),
      ),
      TableActions(
        t("common.table.actions"),
        null,
        (id) => setDeleteId(id),
        (value) => value.userName == "admin",
      ),
    ],
    [t, updateRole],
  );

  if (status !== "success") {
    return <Spinner />;
  }

  return (
    <DataTable
      data={data}
      columns={columns}
      onButtonClick={() => setCreateOpen(true)}
    >
      {createOpen && (
        <CreateUserDialog
          open={createOpen}
          setOpen={setCreateOpen}
          onCreate={() => {
            void utils.user.findAll.invalidate();
          }}
        />
      )}

      {deleteId !== null && (
        <ConfirmDeleteDialog
          open={true}
          setOpen={(value) => {
            if (!value) setDeleteId(null);
          }}
          mutation={deleteMutation}
          data={{ id: deleteId }}
          onDelete={() => {
            utils.user.findAll.setData(undefined, (old) =>
              old?.filter((item) => item.id !== deleteId),
            );
          }}
        />
      )}
    </DataTable>
  );
}
