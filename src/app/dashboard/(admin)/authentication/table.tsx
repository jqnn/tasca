"use client";

import * as React from "react";
import { type ColumnDef } from "@tanstack/react-table";

import { api, type RouterOutputs } from "~/trpc/react";
import CreateAuthenticationMethodDialog from "~/app/dashboard/(admin)/authentication/(dialogs)/create-auth-method";
import { DataTable } from "~/components/table/data-table";
import { ConfirmDeleteDialog } from "~/components/dialogs/delete-dialog";
import { textColumn, dataColumn } from "~/components/table/table";
import TableActions from "~/components/table/table-actions";
import { IconKey } from "@tabler/icons-react";
import { useTranslations } from "next-intl";

type AuthMethodRow = RouterOutputs["authMethod"]["findAll"][number];

export default function AuthenticationMethodsTable({
  demo = false,
}: {
  /** Directory auth methods cannot be created on demo instances. */
  demo?: boolean;
}) {
  const t = useTranslations();
  const utils = api.useUtils();
  const [createOpen, setCreateOpen] = React.useState<boolean>(false);
  const [deleteId, setDeleteId] = React.useState<number | null>(null);
  const authMethods = api.authMethod.findAll.useQuery();
  const deleteMutation = api.authMethod.delete.useMutation();

  const columns = React.useMemo<ColumnDef<AuthMethodRow>[]>(
    () => [
      textColumn("description", t("common.description")),
      textColumn("type", t("common.type")),
      dataColumn(t("common.user"), (method) => String(method._count.User)),
      TableActions(
        t("common.table.actions"),
        null,
        (id) => setDeleteId(id),
        (value) => value.description == "local",
      ),
    ],
    [t],
  );

  return (
    <DataTable
      data={authMethods.data}
      query={authMethods}
      errorTitle={t("user.admin.authMethodsLoadError")}
      empty={{
        icon: <IconKey />,
        title: t("user.admin.authMethodsEmpty.title"),
        description: t("user.admin.authMethodsEmpty.description"),
      }}
      columns={columns}
      title={t("common.sidebar.authMethods")}
      description={
        demo
          ? `${t("user.admin.authMethods")} ${t("demo.authMethods")}`
          : t("user.admin.authMethods")
      }
      onButtonClick={demo ? undefined : () => setCreateOpen(true)}
    >
      {createOpen && (
        <CreateAuthenticationMethodDialog
          open={createOpen}
          setOpen={setCreateOpen}
          onCreate={() => {
            void utils.authMethod.findAll.invalidate();
          }}
        />
      )}

      {deleteId !== null && (
        <ConfirmDeleteDialog
          open={true}
          setOpen={(value) => {
            if (value) return;
            setDeleteId(null);
          }}
          data={{ id: deleteId }}
          onDelete={() => {
            utils.authMethod.findAll.setData(undefined, (old) =>
              old?.filter((item) => item.id !== deleteId),
            );
          }}
          mutation={deleteMutation}
        />
      )}
    </DataTable>
  );
}
