"use client";

import * as React from "react";
import { type ColumnDef } from "@tanstack/react-table";

import { api, type RouterOutputs } from "~/trpc/react";
import CreateAuthenticationMethodDialog from "~/app/dashboard/(admin)/authentication/(dialogs)/create-auth-method";
import { DataTable } from "~/components/table/data-table";
import { ConfirmDeleteDialog } from "~/components/dialogs/delete-dialog";
import { centeredColumn, centeredDataColumn } from "~/components/table/table";
import TableActions from "~/components/table/table-actions";
import Spinner from "~/components/ui/spinner";
import { useTranslations } from "next-intl";

type AuthMethodRow = RouterOutputs["authMethod"]["findAll"][number];

export default function AuthenticationMethodsTable() {
  const t = useTranslations();
  const utils = api.useUtils();
  const [createOpen, setCreateOpen] = React.useState<boolean>(false);
  const [deleteId, setDeleteId] = React.useState<number | null>(null);
  const { data, status } = api.authMethod.findAll.useQuery();
  const deleteMutation = api.authMethod.delete.useMutation();

  const columns = React.useMemo<ColumnDef<AuthMethodRow>[]>(
    () => [
      centeredColumn("description", t("common.description")),
      centeredColumn("type", t("common.type")),
      centeredDataColumn(t("common.user"), (method) =>
        String(method._count.User),
      ),
      TableActions(
        t("common.table.actions"),
        null,
        (id) => setDeleteId(id),
        (value) => value.description == "local",
      ),
    ],
    [t],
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
