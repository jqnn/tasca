"use client";

import * as React from "react";
import { type ColumnDef } from "@tanstack/react-table";

import { api, type RouterOutputs } from "~/trpc/react";
import { Role } from "@prisma/client";
import { DataTable } from "~/components/table/data-table";
import CreateUserDialog from "~/app/dashboard/(admin)/users/(dialogs)/create-user";
import EditUserEmailDialog from "~/app/dashboard/(admin)/users/(dialogs)/edit-user-email";
import { ConfirmDeleteDialog } from "~/components/dialogs/delete-dialog";
import { textColumn, dataColumn } from "~/components/table/table";
import TableActions from "~/components/table/table-actions";
import { beautifyRole, showErrorToast, showToast } from "~/lib/utils";
import { isEnumValue } from "~/lib/enum";
import { isDemoRestrictedError } from "~/lib/demo";
import Spinner from "~/components/ui/spinner";
import { useFormatter, useTranslations } from "next-intl";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";

type UserRow = RouterOutputs["user"]["findAll"][number];

export default function UsersTable({
  protectedUserNames,
  emailLockedUserNames,
}: {
  /** Accounts whose role cannot be changed and that cannot be deleted. */
  protectedUserNames: string[];
  /** Accounts whose email address cannot be changed (the demo accounts). */
  emailLockedUserNames: string[];
}) {
  const t = useTranslations();
  const format = useFormatter();
  const utils = api.useUtils();
  const [createOpen, setCreateOpen] = React.useState<boolean>(false);
  const [deleteId, setDeleteId] = React.useState<number | null>(null);
  const [editId, setEditId] = React.useState<number | null>(null);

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
    onError: (error) => {
      showErrorToast(
        t,
        isDemoRestrictedError(error) ? "demo.restricted" : undefined,
      );
      void utils.user.findAll.invalidate();
    },
  });
  const deleteMutation = api.user.delete.useMutation();

  const columns = React.useMemo<ColumnDef<UserRow>[]>(
    () => [
      textColumn("userName", t("user.userName")),
      textColumn("displayName", t("user.displayName")),
      textColumn("email", t("user.email")),
      dataColumn(t("common.role"), (user) => {
        if (protectedUserNames.includes(user.userName)) {
          return beautifyRole(t, user.role);
        }

        return (
          <div>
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
              <SelectTrigger
                size="sm"
                className="w-40"
                aria-label={t("common.role")}
              >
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
      textColumn("createdAt", t("common.createdAt"), (value) =>
        format.dateTime(value, { dateStyle: "medium", timeStyle: "short" }),
      ),
      TableActions(
        t("common.table.actions"),
        (id) => setEditId(id),
        (id) => setDeleteId(id),
        (value) => protectedUserNames.includes(value.userName),
        {
          // directory users get their address from LDAP/AD
          canEdit: (value) => value.authMethod.type === "LOCAL",
          editDisabled: (value) =>
            emailLockedUserNames.includes(value.userName),
          editLabel: t("user.editEmail"),
        },
      ),
    ],
    [t, format, updateRole, protectedUserNames, emailLockedUserNames],
  );

  if (status !== "success") {
    return <Spinner />;
  }

  const editUser = data.find((user) => user.id === editId);

  return (
    <DataTable
      data={data}
      columns={columns}
      title={t("common.sidebar.users")}
      description={t("user.admin.users")}
      buttonText={t("user.admin.newUser")}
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

      {editUser && (
        <EditUserEmailDialog
          user={editUser}
          setOpen={(value) => {
            if (!value) setEditId(null);
          }}
          onSaved={(email) => {
            utils.user.findAll.setData(undefined, (old) =>
              old?.map((user) =>
                user.id === editUser.id ? { ...user, email } : user,
              ),
            );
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
