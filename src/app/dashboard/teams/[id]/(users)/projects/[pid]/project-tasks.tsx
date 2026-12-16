"use client";

import * as React from "react";
import { useSession } from "~/context/SessionProvider";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  IconAdjustmentsHorizontal,
  IconFilterOff,
  IconLayoutKanban,
  IconList,
  IconListCheck,
  IconPlus,
  IconSearch,
} from "@tabler/icons-react";
import { api } from "~/trpc/react";
import { Checkbox } from "~/components/ui/checkbox";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { EmptyState } from "~/components/ui/empty-state";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { DetailSection } from "~/components/instance/detail";
import { matchesQuery } from "~/components/list-toolbar";
import { useProjectTaskCheck } from "~/components/instance/task-check";
import { StatusDot } from "~/components/project/status-chip";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { localIsoDate } from "~/lib/project-status";
import type { ProjectView } from "~/lib/project-view";
import { cn } from "~/lib/utils";
import { parseTaskParam, TASK_PARAM } from "~/lib/links";
import CreateProjectTaskDialog from "~/app/dashboard/teams/[id]/(users)/projects/[pid]/(dialogs)/create-project-task";
import { TaskSheet } from "~/app/dashboard/teams/[id]/(users)/projects/[pid]/task-sheet";
import { StatusSettingsDialog } from "~/app/dashboard/teams/[id]/(users)/projects/[pid]/status-settings";
import { TaskBoard } from "~/app/dashboard/teams/[id]/(users)/projects/[pid]/task-board";
import {
  DueDate,
  EditorSelect,
  StatusMenu,
  type TaskPatch,
  TrackedTime,
  useQuickUpdate,
} from "~/app/dashboard/teams/[id]/(users)/projects/[pid]/task-parts";
import {
  nameOf,
  type Members,
  type ProjectData,
  type ProjectStatusRow,
  type ProjectTaskRow,
} from "~/app/dashboard/teams/[id]/(users)/projects/[pid]/types";

function TaskRow({
  task,
  status,
  statuses,
  members,
  editable,
  today,
  onOpen,
  onQuickUpdate,
}: {
  task: ProjectTaskRow;
  status: ProjectStatusRow | undefined;
  statuses: ProjectStatusRow[];
  members: Members | undefined;
  editable: boolean;
  today: string;
  onOpen: () => void;
  onQuickUpdate: (patch: TaskPatch) => void;
}) {
  const t = useTranslations();
  const [checked, setChecked] = useProjectTaskCheck(task);
  const firstLine = task.description?.split("\n").find((line) => line.trim());

  // A click anywhere on the row opens the task. Controls in the row (checkbox,
  // status, editor) keep their own behaviour, and so do clicks inside their
  // popups, which React bubbles up through the portal.
  const openFromRow = (event: React.MouseEvent<HTMLLIElement>) => {
    const target = event.target as HTMLElement;
    if (!event.currentTarget.contains(target)) return;
    if (target.closest("button, a, input, label, [role='combobox']")) return;
    // don't open while the user is selecting text
    if (window.getSelection()?.toString()) return;
    onOpen();
  };

  return (
    <li
      onClick={openFromRow}
      className={cn(
        "flex cursor-pointer flex-wrap items-start gap-x-3 gap-y-2 px-4 py-3 transition-colors sm:flex-nowrap sm:items-center",
        checked ? "bg-muted/40" : "hover:bg-muted/30",
      )}
    >
      <Checkbox
        checked={checked}
        disabled={!editable}
        onCheckedChange={(value) => setChecked(value === true)}
        aria-label={t("team.project.markDone", { task: task.task })}
        className="mt-0.5 size-5 rounded-[5px] sm:mt-0"
      />
      <div className="min-w-0 flex-1 basis-40">
        <button
          type="button"
          onClick={onOpen}
          className={cn(
            "focus-visible:ring-ring/50 block max-w-full truncate rounded-sm text-left font-medium outline-none hover:underline focus-visible:ring-[3px]",
            checked && "text-muted-foreground line-through decoration-1",
          )}
        >
          {task.task}
        </button>
        {firstLine && (
          <p className="text-muted-foreground truncate text-sm">{firstLine}</p>
        )}
      </div>
      <div className="flex w-full shrink-0 items-center gap-3 pl-8 sm:w-auto sm:pl-0">
        <div className="flex sm:w-36 sm:justify-end">
          <StatusMenu
            status={status}
            statuses={statuses}
            disabled={!editable}
            onChange={(statusId) => onQuickUpdate({ statusId })}
          />
        </div>
        <EditorSelect
          task={task}
          members={members}
          disabled={!editable}
          onChange={(editorId) => onQuickUpdate({ editorId })}
          className="ml-auto w-48 sm:ml-0"
        />
        <TrackedTime task={task} />
        <DueDate task={task} today={today} />
      </div>
    </li>
  );
}

const ALL = "all";
const ME = "me";
const UNASSIGNED = "none";

export default function ProjectTasksTable({
  project,
  view,
  onViewChange,
}: {
  project: ProjectData;
  view: ProjectView;
  onViewChange: (view: ProjectView) => void;
}) {
  const t = useTranslations();
  const utils = api.useUtils();
  const { data: session } = useSession();
  const myId = session ? Number(session.user.id) : null;
  const [showCreate, setShowCreate] = React.useState(false);
  // status preselected in the create dialog (board column "+")
  const [createStatusId, setCreateStatusId] = React.useState<number>();
  const [showStatuses, setShowStatuses] = React.useState(false);
  // `?task=<id>` (links from search, the home page and e-mails) opens a task
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const linkedTaskId = parseTaskParam(searchParams.get(TASK_PARAM));
  const [openTaskId, setOpenTaskId] = React.useState<number | null>(
    linkedTaskId,
  );
  const [seenLinkedTaskId, setSeenLinkedTaskId] = React.useState(linkedTaskId);
  if (linkedTaskId !== seenLinkedTaskId) {
    setSeenLinkedTaskId(linkedTaskId);
    if (linkedTaskId !== null) setOpenTaskId(linkedTaskId);
  }
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState(ALL);
  const [editorFilter, setEditorFilter] = React.useState(ALL);
  const today = localIsoDate();

  const { data: members } = api.teamMember.findAll.useQuery({
    id: project.teamId,
  });
  const quickUpdate = useQuickUpdate(project, members);

  const statuses = project.ProjectStatus;
  const statusById = React.useMemo(
    () => new Map(statuses.map((status) => [status.id, status])),
    [statuses],
  );

  // by status (in the configured order), then by due date, then oldest first
  const sorted = React.useMemo(() => {
    const rank = new Map(statuses.map((status, index) => [status.id, index]));
    const rankOf = (task: ProjectTaskRow) =>
      task.statusId !== null ? (rank.get(task.statusId) ?? 0) : 0;
    return [...project.ProjectTask].sort(
      (a, b) =>
        rankOf(a) - rankOf(b) ||
        (a.dueDate?.getTime() ?? Infinity) -
          (b.dueDate?.getTime() ?? Infinity) ||
        a.id - b.id,
    );
  }, [project.ProjectTask, statuses]);

  // the board shows every status as a column, so it ignores that filter
  const activeStatusFilter = view === "board" ? ALL : statusFilter;
  const visible = sorted.filter((task) => {
    if (
      activeStatusFilter !== ALL &&
      String(task.statusId) !== activeStatusFilter
    ) {
      return false;
    }
    if (editorFilter === ME && task.editorId !== myId) return false;
    if (editorFilter === UNASSIGNED && task.editorId !== null) return false;
    if (
      editorFilter !== ALL &&
      editorFilter !== ME &&
      editorFilter !== UNASSIGNED &&
      String(task.editorId) !== editorFilter
    ) {
      return false;
    }
    return matchesQuery(search, task.task, task.description);
  });

  const openTask =
    openTaskId !== null
      ? (project.ProjectTask.find((task) => task.id === openTaskId) ?? null)
      : null;
  const editable = project.status === "OPEN";
  const filtered =
    search.trim() !== "" || activeStatusFilter !== ALL || editorFilter !== ALL;

  const openCreate = (statusId?: number) => {
    setCreateStatusId(
      statusId ??
        (activeStatusFilter !== ALL ? Number(activeStatusFilter) : undefined),
    );
    setShowCreate(true);
  };

  const viewSwitch = (
    <SegmentedControl
      label={t("team.project.view.label")}
      value={view}
      onValueChange={onViewChange}
      options={[
        {
          value: "list",
          label: t("team.project.view.list"),
          icon: <IconList />,
        },
        {
          value: "board",
          label: t("team.project.view.board"),
          icon: <IconLayoutKanban />,
        },
      ]}
    />
  );

  const addButton = (
    <Button size="sm" onClick={() => openCreate()}>
      <IconPlus aria-hidden="true" />
      {t("team.project.addTask")}
    </Button>
  );

  return (
    <DetailSection
      title={t("team.process.tasks")}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {viewSwitch}
          {editable && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowStatuses(true)}
              >
                <IconAdjustmentsHorizontal aria-hidden="true" />
                {t("team.project.statuses.manage")}
              </Button>
              {(sorted.length > 0 || view === "board") && addButton}
            </>
          )}
        </div>
      }
    >
      {sorted.length > 0 || view === "board" ? (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative w-full sm:max-w-xs">
              <IconSearch
                aria-hidden="true"
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
              />
              <Input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t("team.project.searchTasks")}
                aria-label={t("team.project.searchTasks")}
                className="pl-9"
              />
            </div>
            <div className="flex gap-2 sm:ml-auto">
              {view === "list" && (
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger
                    className="flex-1 sm:w-44 sm:flex-none"
                    aria-label={t("team.project.filterStatus")}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>
                      {t("team.project.allStatuses")}
                    </SelectItem>
                    <SelectSeparator />
                    {statuses.map((status) => (
                      <SelectItem key={status.id} value={String(status.id)}>
                        <StatusDot color={status.color} />
                        {status.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <Select value={editorFilter} onValueChange={setEditorFilter}>
                <SelectTrigger
                  className="flex-1 sm:w-44 sm:flex-none"
                  aria-label={t("team.project.filterEditor")}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>
                    {t("team.project.allEditors")}
                  </SelectItem>
                  {myId !== null && (
                    <SelectItem value={ME}>{t("team.project.mine")}</SelectItem>
                  )}
                  <SelectItem value={UNASSIGNED}>
                    {t("team.project.unassigned")}
                  </SelectItem>
                  {members && members.length > 0 && <SelectSeparator />}
                  {members?.map((member) => (
                    <SelectItem
                      key={member.userId}
                      value={String(member.userId)}
                    >
                      {nameOf(member.user)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {view === "board" ? (
            <TaskBoard
              tasks={visible}
              statuses={statuses}
              members={members}
              today={today}
              editable={editable}
              onOpen={(task) => setOpenTaskId(task.id)}
              onMove={(task, statusId) => quickUpdate(task, { statusId })}
              onAdd={(statusId) => openCreate(statusId)}
            />
          ) : visible.length > 0 ? (
            <ul className="divide-y overflow-hidden rounded-lg border">
              {visible.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  status={
                    task.statusId !== null
                      ? statusById.get(task.statusId)
                      : undefined
                  }
                  statuses={statuses}
                  members={members}
                  editable={editable}
                  today={today}
                  onOpen={() => setOpenTaskId(task.id)}
                  onQuickUpdate={(patch) => quickUpdate(task, patch)}
                />
              ))}
            </ul>
          ) : (
            <EmptyState
              title={t("components.list.noMatches.title")}
              description={t("team.project.noMatchingTasks")}
              action={
                filtered ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearch("");
                      setStatusFilter(ALL);
                      setEditorFilter(ALL);
                    }}
                  >
                    <IconFilterOff aria-hidden="true" />
                    {t("team.project.resetFilters")}
                  </Button>
                ) : undefined
              }
            />
          )}
        </>
      ) : (
        <EmptyState
          icon={<IconListCheck />}
          title={t("team.project.empty.title")}
          description={t("team.project.empty.description")}
          action={editable ? addButton : undefined}
        />
      )}

      {showCreate && (
        <CreateProjectTaskDialog
          open={showCreate}
          setOpen={setShowCreate}
          projectId={project.id}
          statuses={statuses}
          members={members}
          initialStatusId={createStatusId}
          onCreate={() => {
            void utils.teamProjects.find.invalidate({ id: project.id });
          }}
        />
      )}

      {showStatuses && (
        <StatusSettingsDialog
          open={showStatuses}
          setOpen={setShowStatuses}
          project={project}
        />
      )}

      <TaskSheet
        task={openTask}
        statuses={statuses}
        members={members}
        editable={editable}
        onOpenChange={(open) => {
          if (open) return;
          setOpenTaskId(null);
          if (linkedTaskId !== null) {
            router.replace(pathname, { scroll: false });
          }
        }}
      />
    </DetailSection>
  );
}
