"use client";

import * as React from "react";
import { type ColumnDef } from "@tanstack/react-table";

import type { TemplateTask } from "@prisma/client";
import { SortableDataTable } from "~/components/table/sortable-table";
import { api } from "~/trpc/react";
import { showErrorToast, showToast } from "~/lib/utils";
import { textColumn } from "~/components/table/table";
import { ConfirmDeleteDialog } from "~/components/dialogs/delete-dialog";
import TableActions from "~/components/table/table-actions";
import CreateTemplateTaskDialog from "~/app/dashboard/teams/[id]/(owner)/templates/[tid]/(dialogs)/create-template-task";
import { useTranslations } from "next-intl";

export default function TemplateTaskTable({
  templateId,
  tasks,
}: {
  templateId: number;
  tasks: TemplateTask[];
}) {
  const t = useTranslations();
  const [createOpen, setCreateOpen] = React.useState<boolean>(false);
  const [deleteId, setDeleteId] = React.useState<number | null>(null);
  const utils = api.useUtils();
  const tableData = React.useMemo(
    () => [...tasks].sort((a, b) => a.order - b.order),
    [tasks],
  );
  const deleteMutation = api.templateTask.delete.useMutation();

  const updateTaskOrder = api.templateTask.updateOrder.useMutation({
    onMutate: () => {
      showToast(
        t("common.table.save-order.loading.title"),
        t("common.table.save-order.loading.message"),
      );
    },
    onSuccess: () => {
      showToast(
        t("common.table.save-order.success.title"),
        t("common.table.save-order.success.message"),
      );
    },
    onError: () => {
      showErrorToast(t);
    },
  });

  const columns = React.useMemo<ColumnDef<TemplateTask>[]>(
    () => [
      textColumn("task", t("team.common.task")),
      textColumn("description", t("common.description")),
      TableActions(t("common.table.actions"), null, (id) => setDeleteId(id)),
    ],
    [t],
  );

  return (
    <div className="mt-8 w-full">
      <SortableDataTable
        data={tableData}
        columns={columns}
        buttonText={t("team.project.addTask")}
        onButtonClick={() => setCreateOpen(true)}
        onSaveButtonClick={(data) => {
          updateTaskOrder.mutate({
            templateId: templateId,
            tasks: data,
          });
        }}
      >
        {createOpen && (
          <CreateTemplateTaskDialog
            templateId={templateId}
            order={tableData.length + 1}
            open={createOpen}
            setOpen={setCreateOpen}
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
