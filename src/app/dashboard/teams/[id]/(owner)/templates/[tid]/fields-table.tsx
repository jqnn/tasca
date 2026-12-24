"use client";

import * as React from "react";
import { type ColumnDef } from "@tanstack/react-table";

import type { TemplateField } from "@prisma/client";
import { SortableDataTable } from "~/components/table/sortable-table";
import { api } from "~/trpc/react";
import { textColumn } from "~/components/table/table";
import TableActions from "~/components/table/table-actions";
import { ConfirmDeleteDialog } from "~/components/dialogs/delete-dialog";
import { beautifyFieldType, showErrorToast, showToast } from "~/lib/utils";
import CreateTemplateFieldDialog from "~/app/dashboard/teams/[id]/(owner)/templates/[tid]/(dialogs)/create-template-field";
import { useTranslations } from "next-intl";
import { IconForms } from "@tabler/icons-react";
import { stringList } from "~/lib/process-fields";

export default function TemplateFieldsTable({
  templateId,
  fields,
}: {
  templateId: number;
  fields: TemplateField[];
}) {
  const t = useTranslations();
  const [createOpen, setCreateOpen] = React.useState<boolean>(false);
  const [deleteId, setDeleteId] = React.useState<number | null>(null);
  const [editId, setEditId] = React.useState<number | null>(null);
  const utils = api.useUtils();
  const tableData = React.useMemo(
    () => [...fields].sort((a, b) => a.order - b.order),
    [fields],
  );

  const deleteMutation = api.templateField.delete.useMutation();
  const updateOrderMutation = api.templateField.updateOrder.useMutation({
    onSuccess: () => {
      void utils.template.find.invalidate({ id: templateId });
      showToast(
        t("common.table.save-order.success.title"),
        t("common.table.save-order.success.message"),
      );
    },
    onError: (error) => showErrorToast(t, error),
  });

  const columns = React.useMemo<ColumnDef<TemplateField>[]>(
    () => [
      textColumn("label", t("team.field.label")),
      textColumn("placeHolder", t("team.field.placeHolder")),
      textColumn("fieldType", t("common.type"), (type) =>
        beautifyFieldType(t, type),
      ),
      textColumn("options", t("team.templates.choices"), (options) =>
        stringList(options).join(", "),
      ),
      TableActions(
        t("common.table.actions"),
        (id) => setEditId(id),
        (id) => setDeleteId(id),
      ),
    ],
    [t],
  );

  return (
    <div className="mt-8 w-full">
      <SortableDataTable
        data={tableData}
        columns={columns}
        buttonText={t("team.templates.addField")}
        onButtonClick={() => setCreateOpen(true)}
        onSaveButtonClick={(data) =>
          updateOrderMutation.mutateAsync({ templateId, fields: data })
        }
        empty={{
          icon: <IconForms />,
          title: t("team.templates.noFields.title"),
          description: t("team.templates.noFields.description"),
        }}
      >
        {createOpen && (
          <CreateTemplateFieldDialog
            templateId={templateId}
            order={tableData.length + 1}
            open={createOpen}
            setOpen={setCreateOpen}
            onCreate={() => {
              void utils.template.find.invalidate({ id: templateId });
            }}
          />
        )}

        {editId !== null && (
          <CreateTemplateFieldDialog
            templateId={templateId}
            order={0}
            field={fields.find((field) => field.id === editId)}
            open={true}
            setOpen={(value) => {
              if (!value) setEditId(null);
            }}
            onCreate={() => {
              void utils.template.find.invalidate({ id: templateId });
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
            mutation={deleteMutation}
            data={{ id: deleteId }}
            onDelete={() => {
              void utils.template.find.invalidate({ id: templateId });
            }}
          />
        )}
      </SortableDataTable>
    </div>
  );
}
