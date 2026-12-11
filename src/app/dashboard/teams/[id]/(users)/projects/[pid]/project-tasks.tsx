"use client";

import * as React from "react";
import { type ColumnDef } from "@tanstack/react-table";

import { type Project } from "@prisma/client";
import { DataTable } from "~/components/table/data-table";
import { centeredColumn, centeredDataColumn } from "~/components/table/table";
import { ProjectTaskCheck } from "~/components/instance/task-check";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "~/components/ui/tooltip";
import CreateProjectTaskDialog from "~/app/dashboard/teams/[id]/(users)/projects/[pid]/(dialogs)/create-project-task";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { api, type RouterOutputs } from "~/trpc/react";
import Spinner from "~/components/ui/spinner";
import { showErrorToast, showToast } from "~/lib/utils";
import { useTranslations } from "next-intl";

type ProjectTaskRow = NonNullable<
  RouterOutputs["teamProjects"]["find"]
>["ProjectTask"][number];

export default function ProjectTasksTable({
  project,
  tasks,
}: {
  project: Project;
  tasks: ProjectTaskRow[];
}) {
  const t = useTranslations();
  const utils = api.useUtils();
  const [showModal, setShowModal] = React.useState(false);
  const { data, status } = api.teamMember.findAll.useQuery({
    id: project.teamId,
  });

  const { mutate: updateTaskEditor } =
    api.teamProjects.updateTaskEditor.useMutation({
      onMutate: () => {
        showToast(
          t("team.update-editor.loading.title"),
          t("team.update-editor.loading.message"),
        );
      },
      onSuccess: () => {
        showToast(
          t("team.update-editor.success.title"),
          t("team.update-editor.success.message"),
        );
      },
      onError: () => {
        showErrorToast(t);
      },
      onSettled: () => {
        void utils.teamProjects.find.invalidate({ id: project.id });
      },
    });

  const columns = React.useMemo<ColumnDef<ProjectTaskRow>[]>(
    () => [
      {
        accessorKey: "checked",
        header: () => <div />,
        cell: ({ row }) => {
          return <ProjectTaskCheck task={row.original} />;
        },
      },
      centeredDataColumn(t("team.common.task"), (value) => (
        <Tooltip>
          <TooltipTrigger>{value.task}</TooltipTrigger>
          {value.description && (
            <TooltipContent>
              <p>{value.description}</p>
            </TooltipContent>
          )}
        </Tooltip>
      )),
      {
        accessorKey: "editorId",
        header: () => (
          <div className="text-center">{t("team.common.editor")}</div>
        ),
        cell: ({ row }) => {
          if (row.original.status == "COMPLETED") {
            const editor = row.original.editor;
            if (!editor)
              return <div className={"text-center"}>{t("common.unknown")}</div>;
            return (
              <div className={"text-center"}>
                {editor.displayName ?? editor.userName}
              </div>
            );
          }

          return (
            <div className={"flex flex-row justify-center gap-2"}>
              <Select
                defaultValue={String(row.original.editorId)}
                onValueChange={(value) => {
                  updateTaskEditor({
                    id: row.original.id,
                    editorId: Number(value),
                  });
                }}
              >
                <SelectTrigger className="w-1/2">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {data?.map((value) => (
                    <SelectItem key={value.userId} value={String(value.userId)}>
                      {value.user.displayName ?? value.user.userName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          );
        },
      },
      centeredColumn("updatedAt", t("team.common.editedAt"), (value) =>
        value.toLocaleString(),
      ),
    ],
    [t, data, updateTaskEditor],
  );

  if (status !== "success") {
    return <Spinner />;
  }

  return (
    <>
      <DataTable
        data={tasks}
        columns={columns}
        className={"mt-8"}
        onButtonClick={() => setShowModal(true)}
      />

      {showModal && (
        <CreateProjectTaskDialog
          open={showModal}
          setOpen={setShowModal}
          projectId={project.id}
          onCreate={() => {
            void utils.teamProjects.find.invalidate({ id: project.id });
          }}
        />
      )}
    </>
  );
}
