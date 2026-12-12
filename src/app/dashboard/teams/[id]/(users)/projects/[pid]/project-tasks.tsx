"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { IconListCheck, IconPlus } from "@tabler/icons-react";
import { type Project } from "@prisma/client";
import { ChecklistItem } from "~/components/instance/checklist-item";
import { useProjectTaskCheck } from "~/components/instance/task-check";
import CreateProjectTaskDialog from "~/app/dashboard/teams/[id]/(users)/projects/[pid]/(dialogs)/create-project-task";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Button } from "~/components/ui/button";
import { EmptyState } from "~/components/ui/empty-state";
import { DetailSection } from "~/components/instance/detail";
import { api, type RouterOutputs } from "~/trpc/react";
import { showErrorToast, showToast } from "~/lib/utils";

type ProjectTaskRow = NonNullable<
  RouterOutputs["teamProjects"]["find"]
>["ProjectTask"][number];
type Members = RouterOutputs["teamMember"]["findAll"];

function ProjectTask({
  task,
  members,
  disabled,
  onEditorChange,
}: {
  task: ProjectTaskRow;
  members: Members | undefined;
  disabled: boolean;
  onEditorChange: (taskId: number, editorId: number) => void;
}) {
  const t = useTranslations();
  const [checked, setChecked] = useProjectTaskCheck(task);
  const editorName = task.editor
    ? (task.editor.displayName ?? task.editor.userName)
    : t("common.unknown");

  return (
    <ChecklistItem
      title={task.task}
      description={task.description}
      checked={checked}
      onCheckedChange={setChecked}
      disabled={disabled}
      aside={
        task.status === "COMPLETED" || disabled ? (
          <span className="text-muted-foreground mt-0.5 inline-block text-sm">
            {editorName}
          </span>
        ) : (
          <Select
            defaultValue={task.editorId ? String(task.editorId) : undefined}
            onValueChange={(value) => onEditorChange(task.id, Number(value))}
          >
            <SelectTrigger
              size="sm"
              className="w-44"
              aria-label={t("team.common.editor")}
            >
              <SelectValue placeholder={t("team.common.editor")} />
            </SelectTrigger>
            <SelectContent>
              {members?.map((member) => (
                <SelectItem key={member.userId} value={String(member.userId)}>
                  {member.user.displayName ?? member.user.userName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )
      }
    />
  );
}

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
  const { data: members } = api.teamMember.findAll.useQuery({
    id: project.teamId,
  });

  const { mutate: updateTaskEditor } =
    api.teamProjects.updateTaskEditor.useMutation({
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

  const sorted = React.useMemo(
    () => [...tasks].sort((a, b) => a.id - b.id),
    [tasks],
  );
  const editable = project.status === "OPEN";

  const addButton = (
    <Button variant="outline" size="sm" onClick={() => setShowModal(true)}>
      <IconPlus aria-hidden="true" />
      {t("team.project.addTask")}
    </Button>
  );

  return (
    <DetailSection
      title={t("team.process.tasks")}
      actions={editable && sorted.length > 0 ? addButton : undefined}
    >
      {sorted.length > 0 ? (
        <ul className="divide-y overflow-hidden rounded-lg border">
          {sorted.map((task) => (
            <ProjectTask
              key={task.id}
              task={task}
              members={members}
              disabled={!editable}
              onEditorChange={(id, editorId) =>
                updateTaskEditor({ id, editorId })
              }
            />
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={<IconListCheck />}
          title={t("team.project.empty.title")}
          description={t("team.project.empty.description")}
          action={editable ? addButton : undefined}
        />
      )}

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
    </DetailSection>
  );
}
