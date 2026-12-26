"use client";

import * as React from "react";
import { type ColumnDef } from "@tanstack/react-table";

import type { TemplateField } from "@prisma/client";
import { SortableDataTable } from "~/components/table/sortable-table";
import { api } from "~/trpc/react";
import { dataColumn, textColumn } from "~/components/table/table";
import TableActions from "~/components/table/table-actions";
import { ConfirmDeleteDialog } from "~/components/dialogs/delete-dialog";
import { beautifyFieldType, showErrorToast, showToast } from "~/lib/utils";
import CreateTemplateFieldDialog from "~/app/dashboard/teams/[id]/(owner)/templates/[tid]/(dialogs)/create-template-field";
import { useFormatter, useTranslations } from "next-intl";
import { IconForms } from "@tabler/icons-react";
import { isIsoDate, stringList } from "~/lib/process-fields";
import { isoDateToDate } from "~/lib/validators/project";

export default function TemplateFieldsTable({
  templateId,
  fields,
}: {
  templateId: number;
  fields: TemplateField[];
}) {
  const t = useTranslations();
  const format = useFormatter();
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
      textColumn("fieldType", t("common.type"), (type) =>
        beautifyFieldType(t, type),
      ),
      textColumn("required", t("team.templates.required"), (required) =>
        t(required ? "forms.yes" : "forms.no"),
      ),
      dataColumn(
        t("team.templates.defaultValue"),
        ({ fieldType, defaultValue }) =>
          defaultValue !== null &&
          fieldType === "DATE" &&
          isIsoDate(defaultValue)
            ? format.dateTime(isoDateToDate(defaultValue), {
                dateStyle: "medium",
                timeZone: "UTC",
              })
            : defaultValue,
      ),
      textColumn("options", t("team.templates.choices"), (options) =>
        stringList(options).join(", "),
      ),
      textColumn("placeHolder", t("team.field.placeHolder")),
      TableActions(
        t("common.table.actions"),
        (id) => setEditId(id),
        (id) => setDeleteId(id),
      ),
    ],
    [t, format],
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
