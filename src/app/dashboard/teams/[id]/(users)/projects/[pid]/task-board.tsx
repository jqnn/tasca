"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { IconGripVertical, IconPlus } from "@tabler/icons-react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
} from "@dnd-kit/core";
import { StatusDot } from "~/components/project/status-chip";
import { cn } from "~/lib/utils";
import {
  DueDate,
  EditorMenu,
  TrackedTime,
} from "~/app/dashboard/teams/[id]/(users)/projects/[pid]/task-parts";
import type {
  Members,
  ProjectStatusRow,
  ProjectTaskRow,
} from "~/app/dashboard/teams/[id]/(users)/projects/[pid]/types";

const COLUMN_PREFIX = "status-";

function columnId(statusId: number) {
  return `${COLUMN_PREFIX}${statusId}`;
}

function statusIdOf(id: string | number | undefined | null) {
  if (typeof id !== "string" || !id.startsWith(COLUMN_PREFIX)) return null;
  return Number(id.slice(COLUMN_PREFIX.length));
}

/**
 * Keyboard dragging jumps a whole column per arrow key (left/right) instead
 * of moving the card a few pixels. Up/down do nothing: cards in a column are
 * sorted, not placed.
 */
const columnCoordinates: KeyboardCoordinateGetter = (
  event,
  { context: { droppableRects, droppableContainers, collisionRect } },
) => {
  const direction =
    event.code === "ArrowRight" ? 1 : event.code === "ArrowLeft" ? -1 : 0;
  if (direction === 0 || !collisionRect) return undefined;
  event.preventDefault();

  const columns = droppableContainers
    .getEnabled()
    .map((container) => droppableRects.get(container.id))
    .filter((rect) => rect !== undefined)
    .sort((a, b) => a.left - b.left);
  const center = collisionRect.left + collisionRect.width / 2;
  const target =
    direction > 0
      ? columns.find((rect) => rect.left > center)
      : columns.reverse().find((rect) => rect.left + rect.width < center);
  if (!target) return undefined;

  return {
    x: target.left + (target.width - collisionRect.width) / 2,
    y: target.top + 48,
  };
};

function CardBody({
  task,
  members,
  today,
  done,
  handle,
  onOpen,
}: {
  task: ProjectTaskRow;
  members: Members | undefined;
  today: string;
  done: boolean;
  handle?: React.ReactNode;
  onOpen?: () => void;
}) {
  const firstLine = task.description?.split("\n").find((line) => line.trim());

  return (
    <>
      <div className="flex items-start gap-1">
        <button
          type="button"
          onClick={onOpen}
          className={cn(
            "focus-visible:ring-ring/50 line-clamp-2 min-w-0 flex-1 rounded-sm text-left text-sm font-medium wrap-anywhere outline-none hover:underline focus-visible:ring-[3px]",
            done && "text-muted-foreground line-through decoration-1",
          )}
        >
          {task.task}
        </button>
        {handle}
      </div>
      {firstLine && (
        <p className="text-muted-foreground mt-1 line-clamp-2 text-xs wrap-anywhere">
          {firstLine}
        </p>
      )}
      <div className="mt-3 flex min-h-7 items-center gap-2">
        <DueDate task={task} today={today} compact />
        <TrackedTime task={task} compact />
        <div className="ml-auto">
          <EditorMenu
            task={task}
            members={members}
            disabled
            onChange={() => undefined}
          />
        </div>
      </div>
    </>
  );
}

function BoardCard({
  task,
  members,
  today,
  done,
  editable,
  onOpen,
}: {
  task: ProjectTaskRow;
  members: Members | undefined;
  today: string;
  done: boolean;
  editable: boolean;
  onOpen: () => void;
}) {
  const t = useTranslations("team.project.board");
  const { setNodeRef, setActivatorNodeRef, listeners, attributes, isDragging } =
    useDraggable({ id: task.id, disabled: !editable });

  return (
    <li
      ref={setNodeRef}
      // the whole card can be dragged with mouse or touch; the keyboard
      // starts a drag only from the grip button
      {...listeners}
      className={cn(
        "bg-card rounded-lg border p-3 shadow-xs transition-[opacity,box-shadow]",
        editable && "cursor-grab hover:shadow-sm",
        done && "bg-muted/40",
        isDragging && "opacity-40",
      )}
    >
      <CardBody
        task={task}
        members={members}
        today={today}
        done={done}
        onOpen={onOpen}
        handle={
          editable ? (
            <button
              type="button"
              ref={setActivatorNodeRef}
              {...attributes}
              aria-label={t("move", { task: task.task })}
              className="text-muted-foreground/70 hover:text-foreground focus-visible:ring-ring/50 -mt-0.5 -mr-1 shrink-0 cursor-grab rounded-sm p-0.5 outline-none focus-visible:ring-[3px]"
            >
              <IconGripVertical className="size-4" aria-hidden="true" />
            </button>
          ) : undefined
        }
      />
    </li>
  );
}

function BoardColumn({
  status,
  tasks,
  members,
  today,
  editable,
  onOpen,
  onAdd,
}: {
  status: ProjectStatusRow;
  tasks: ProjectTaskRow[];
  members: Members | undefined;
  today: string;
  editable: boolean;
  onOpen: (task: ProjectTaskRow) => void;
  onAdd: () => void;
}) {
  const t = useTranslations("team.project.board");
  const headingId = React.useId();
  const { setNodeRef, isOver } = useDroppable({ id: columnId(status.id) });

  return (
    <section
      ref={setNodeRef}
      aria-labelledby={headingId}
      className={cn(
        "bg-muted/50 flex max-w-96 min-w-64 flex-1 basis-0 flex-col rounded-xl border border-transparent p-2 transition-colors",
        isOver && "border-ring/50 bg-accent/40",
      )}
    >
      <header className="flex items-center gap-2 px-1.5 pt-1 pb-2.5">
        <StatusDot color={status.color} />
        <h3 id={headingId} className="min-w-0 truncate text-sm font-semibold">
          {status.name}
        </h3>
        <span className="text-muted-foreground text-xs tabular-nums">
          {tasks.length}
        </span>
        {editable && (
          <button
            type="button"
            onClick={onAdd}
            aria-label={t("addTo", { status: status.name })}
            title={t("addTo", { status: status.name })}
            className="text-muted-foreground hover:text-foreground hover:bg-background focus-visible:ring-ring/50 ml-auto rounded-md p-1 outline-none focus-visible:ring-[3px]"
          >
            <IconPlus className="size-4" aria-hidden="true" />
          </button>
        )}
      </header>
      <ul className="flex min-h-24 flex-1 flex-col gap-2">
        {tasks.map((task) => (
          <BoardCard
            key={task.id}
            task={task}
            members={members}
            today={today}
            done={status.done}
            editable={editable}
            onOpen={() => onOpen(task)}
          />
        ))}
        {tasks.length === 0 && (
          <li className="text-muted-foreground flex flex-1 items-center justify-center rounded-lg border border-dashed px-3 py-6 text-center text-xs">
            {t("emptyColumn")}
          </li>
        )}
      </ul>
    </section>
  );
}

/**
 * Kanban board: one column per status, in the configured order. Moving a
 * card to another column changes the task's status.
 */
export function TaskBoard({
  tasks,
  statuses,
  members,
  today,
  editable,
  onOpen,
  onMove,
  onAdd,
}: {
  tasks: ProjectTaskRow[];
  statuses: ProjectStatusRow[];
  members: Members | undefined;
  today: string;
  editable: boolean;
  onOpen: (task: ProjectTaskRow) => void;
  onMove: (task: ProjectTaskRow, statusId: number) => void;
  onAdd: (statusId: number) => void;
}) {
  const t = useTranslations("team.project.board");
  const [activeId, setActiveId] = React.useState<number | null>(null);

  const sensors = useSensors(
    // a short way before a drag starts, so clicks still open the task
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // press and hold on touch screens; a swipe keeps scrolling the board
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, { coordinateGetter: columnCoordinates }),
  );

  const fallbackStatus = statuses[0];
  const byColumn = React.useMemo(() => {
    const columns = new Map<number, ProjectTaskRow[]>(
      statuses.map((status) => [status.id, []]),
    );
    for (const task of tasks) {
      const column =
        (task.statusId !== null ? columns.get(task.statusId) : undefined) ??
        (fallbackStatus ? columns.get(fallbackStatus.id) : undefined);
      column?.push(task);
    }
    return columns;
  }, [tasks, statuses, fallbackStatus]);

  const taskById = (id: string | number) =>
    tasks.find((task) => task.id === Number(id));
  const statusName = (id: string | number | undefined | null) => {
    const statusId = statusIdOf(id);
    return statuses.find((status) => status.id === statusId)?.name ?? "";
  };

  const announcements: Announcements = {
    onDragStart: ({ active }) =>
      t("announce.start", { task: taskById(active.id)?.task ?? "" }),
    onDragOver: ({ active, over }) =>
      over
        ? t("announce.over", {
            task: taskById(active.id)?.task ?? "",
            status: statusName(over.id),
          })
        : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? t("announce.end", {
            task: taskById(active.id)?.task ?? "",
            status: statusName(over.id),
          })
        : t("announce.cancel", { task: taskById(active.id)?.task ?? "" }),
    onDragCancel: ({ active }) =>
      t("announce.cancel", { task: taskById(active.id)?.task ?? "" }),
  };

  const handleDragStart = ({ active }: DragStartEvent) => {
    setActiveId(Number(active.id));
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null);
    const task = taskById(active.id);
    const statusId = statusIdOf(over?.id);
    if (task && statusId !== null && statusId !== task.statusId) {
      onMove(task, statusId);
    }
  };

  const activeTask = activeId !== null ? taskById(activeId) : undefined;
  const activeDone =
    statuses.find((status) => status.id === activeTask?.statusId)?.done ??
    false;

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveId(null)}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: t("instructions") },
      }}
    >
      <div className="-mx-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0">
        <div className="flex items-stretch gap-3">
          {statuses.map((status) => (
            <BoardColumn
              key={status.id}
              status={status}
              tasks={byColumn.get(status.id) ?? []}
              members={members}
              today={today}
              editable={editable}
              onOpen={onOpen}
              onAdd={() => onAdd(status.id)}
            />
          ))}
        </div>
      </div>

      <DragOverlay dropAnimation={null}>
        {activeTask ? (
          <div className="bg-card w-68 rotate-2 cursor-grabbing rounded-lg border p-3 shadow-lg">
            <CardBody
              task={activeTask}
              members={members}
              today={today}
              done={activeDone}
            />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
