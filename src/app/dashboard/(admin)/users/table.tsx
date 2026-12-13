"use client";

import * as React from "react";
import { type ColumnDef } from "@tanstack/react-table";
import { IconEdit, IconUserCheck, IconUserOff } from "@tabler/icons-react";

import { api, type RouterOutputs } from "~/trpc/react";
import { Role } from "@prisma/client";
import { DataTable } from "~/components/table/data-table";
import CreateUserDialog from "~/app/dashboard/(admin)/users/(dialogs)/create-user";
import EditUserEmailDialog from "~/app/dashboard/(admin)/users/(dialogs)/edit-user-email";
import { ConfirmDeleteDialog } from "~/components/dialogs/delete-dialog";
import { textColumn, dataColumn } from "~/components/table/table";
import { Button } from "~/components/ui/button";
import { beautifyRole, cn, showErrorToast, showToast } from "~/lib/utils";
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
  currentUserId,
  protectedUserNames,
  emailLockedUserNames,
}: {
  /** The signed-in admin, who cannot deactivate their own account. */
  currentUserId: number;
  /** Accounts whose role cannot be changed and that cannot be deactivated. */
  protectedUserNames: string[];
  /** Accounts whose email address cannot be changed (the demo accounts). */
  emailLockedUserNames: string[];
}) {
  const t = useTranslations();
  const format = useFormatter();
  const utils = api.useUtils();
  const [createOpen, setCreateOpen] = React.useState<boolean>(false);
  const [deactivateId, setDeactivateId] = React.useState<number | null>(null);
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
  const setActiveMutation = api.user.setActive.useMutation();
  const { mutate: setActive } = setActiveMutation;

  const markActive = React.useCallback(
    (id: number, active: boolean) => {
      utils.user.findAll.setData(undefined, (old) =>
        old?.map((user) => (user.id === id ? { ...user, active } : user)),
      );
    },
    [utils],
  );

  const activate = React.useCallback(
    (id: number) => {
      showToast(
        t("user.activate.loading.title"),
        t("user.activate.loading.message"),
      );
      setActive(
        { id, active: true },
        {
          onSuccess: () => {
            markActive(id, true);
            showToast(
              t("user.activate.success.title"),
              t("user.activate.success.message"),
            );
          },
          onError: (error) => {
            showErrorToast(
              t,
              isDemoRestrictedError(error) ? "demo.restricted" : undefined,
            );
          },
        },
      );
    },
    [t, setActive, markActive],
  );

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
      dataColumn(t("user.status.label"), (user) => (
        <span
          className={cn(
            "inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap",
            user.active
              ? "bg-accent text-accent-foreground"
              : "bg-muted text-muted-foreground",
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "size-1.5 rounded-full",
              user.active ? "bg-accent-foreground" : "bg-muted-foreground/60",
            )}
          />
          {user.active ? t("user.status.active") : t("user.status.inactive")}
        </span>
      )),
      textColumn("createdAt", t("common.createdAt"), (value) =>
        format.dateTime(value, { dateStyle: "medium", timeStyle: "short" }),
      ),
      {
        accessorKey: "actions",
        header: () => (
          <span className="sr-only">{t("common.table.actions")}</span>
        ),
        cell: ({ row }) => {
          const user = row.original;
          const isProtected = protectedUserNames.includes(user.userName);
          const isSelf = user.id === currentUserId;
          const editLabel = t("user.editEmail");
          const toggleLabel = user.active
            ? t("user.deactivate.action")
            : t("user.activate.action");
          return (
            <div className="flex flex-row justify-end gap-1">
              {/* directory users get their address from LDAP/AD */}
              {user.authMethod.type === "LOCAL" && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={editLabel}
                  title={editLabel}
                  disabled={emailLockedUserNames.includes(user.userName)}
                  onClick={() => setEditId(user.id)}
                >
                  <IconEdit aria-hidden="true" />
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={toggleLabel}
                title={
                  isSelf && user.active
                    ? t("user.deactivate.self")
                    : toggleLabel
                }
                disabled={isProtected || (isSelf && user.active)}
                onClick={() =>
                  user.active ? setDeactivateId(user.id) : activate(user.id)
                }
              >
                {user.active ? (
                  <IconUserOff aria-hidden="true" />
                ) : (
                  <IconUserCheck aria-hidden="true" />
                )}
              </Button>
            </div>
          );
        },
      },
    ],
    [
      t,
      format,
      updateRole,
      activate,
      currentUserId,
      protectedUserNames,
      emailLockedUserNames,
    ],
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

      {deactivateId !== null && (
        <ConfirmDeleteDialog
          open={true}
          setOpen={(value) => {
            if (!value) setDeactivateId(null);
          }}
          mutation={setActiveMutation}
          data={{ id: deactivateId, active: false }}
          onDelete={() => markActive(deactivateId, false)}
          dialogMessages="user.deactivate.dialog"
          mutationMessages={{
            loading: "user.deactivate.loading",
            success: "user.deactivate.success",
          }}
          confirmLabel={t("user.deactivate.action")}
        />
      )}
    </DataTable>
  );
}
