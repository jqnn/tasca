"use client";

import * as React from "react";
import { type ColumnDef } from "@tanstack/react-table";

import type { TemplateField } from "@prisma/client";
import { SortableDataTable } from "~/components/table/sortable-table";
import { api } from "~/trpc/react";
import { showErrorToast, showToast } from "~/lib/utils";
import { textColumn } from "~/components/table/table";
import { ConfirmDeleteDialog } from "~/components/dialogs/delete-dialog";
import TableActions from "~/components/table/table-actions";
import CreateTemplateTaskDialog, {
  type TemplateStep,
} from "~/app/dashboard/teams/[id]/(owner)/templates/[tid]/(dialogs)/create-template-task";
import { useTranslations } from "next-intl";
import { IconListCheck } from "@tabler/icons-react";
import { personName } from "~/components/instance/process-people";
import { stringList } from "~/lib/process-fields";
import { stepTextSummary } from "~/lib/step-text";

export default function TemplateTaskTable({
  templateId,
  teamId,
  tasks,
  fields,
}: {
  templateId: number;
  teamId: number;
  tasks: TemplateStep[];
  fields: TemplateField[];
}) {
  const t = useTranslations();
  const [createOpen, setCreateOpen] = React.useState<boolean>(false);
  const [deleteId, setDeleteId] = React.useState<number | null>(null);
  const [editId, setEditId] = React.useState<number | null>(null);
  const utils = api.useUtils();
  const tableData = React.useMemo(
    () => [...tasks].sort((a, b) => a.order - b.order),
    [tasks],
  );
  const deleteMutation = api.templateTask.delete.useMutation();

  const updateTaskOrder = api.templateTask.updateOrder.useMutation({
    onSuccess: () => {
      void utils.template.find.invalidate({ id: templateId });
      showToast(
        t("common.table.save-order.success.title"),
        t("common.table.save-order.success.message"),
      );
    },
    onError: (error) => showErrorToast(t, error),
  });

  const columns = React.useMemo<ColumnDef<TemplateStep>[]>(
    () => [
      textColumn("task", t("team.common.task")),
      textColumn(
        "description",
        t("forms.templateTask.instructions"),
        stepTextSummary,
      ),
      {
        id: "people",
        header: t("team.templates.people"),
        cell: ({ row: { original: step } }) => {
          if (!step.assignee && step.dueAfterDays === null) return null;
          return (
            <div>
              <p>
                {step.assignee ? (
                  personName(step.assignee)
                ) : (
                  <span className="text-muted-foreground">
                    {t("team.process.unassigned")}
                  </span>
                )}
              </p>
              {step.dueAfterDays !== null && (
                <p className="text-muted-foreground text-xs">
                  {t("team.templates.dueAfterDays", {
                    days: step.dueAfterDays,
                  })}
                </p>
              )}
            </div>
          );
        },
      },
      {
        id: "condition",
        header: t("team.templates.condition"),
        cell: ({ row }) => {
          const field = fields.find(
            (candidate) => candidate.id === row.original.conditionFieldId,
          );
          const values = stringList(row.original.conditionValues);
          if (!field || values.length === 0) {
            return (
              <span className="text-muted-foreground">
                {t("team.templates.always")}
              </span>
            );
          }
          return t("team.process.step.condition", {
            field: field.label,
            values: values.join(t("team.process.or")),
          });
        },
      },
      TableActions(
        t("common.table.actions"),
        (id) => setEditId(id),
        (id) => setDeleteId(id),
      ),
    ],
    [t, fields],
  );

  return (
    <div className="mt-8 w-full">
      <SortableDataTable
        data={tableData}
        columns={columns}
        buttonText={t("team.project.addTask")}
        onButtonClick={() => setCreateOpen(true)}
        onSaveButtonClick={(data) =>
          updateTaskOrder.mutateAsync({ templateId, tasks: data })
        }
        empty={{
          icon: <IconListCheck />,
          title: t("team.templates.noTasks.title"),
          description: t("team.templates.noTasks.description"),
        }}
      >
        {createOpen && (
          <CreateTemplateTaskDialog
            fields={fields}
            templateId={templateId}
            teamId={teamId}
            order={tableData.length + 1}
            open={createOpen}
            setOpen={setCreateOpen}
            onCreate={() => {
              void utils.template.find.invalidate({ id: templateId });
            }}
          />
        )}

        {editId !== null && (
          <CreateTemplateTaskDialog
            fields={fields}
            templateId={templateId}
            teamId={teamId}
            order={0}
            task={tasks.find((task) => task.id === editId)}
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
