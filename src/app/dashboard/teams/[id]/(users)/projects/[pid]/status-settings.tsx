"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import {
  IconArrowDown,
  IconArrowUp,
  IconCheck,
  IconPlus,
  IconTrash,
} from "@tabler/icons-react";
import { TRPCClientError } from "@trpc/client";
import { api } from "~/trpc/react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "~/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Button, buttonVariants } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Switch } from "~/components/ui/switch";
import { StatusDot } from "~/components/project/status-chip";
import { statusNameSchema } from "~/components/forms/schemas";
import {
  hasRequiredStatuses,
  PROJECT_STATUS_COLORS,
  PROJECT_STATUS_MAX,
  type ProjectStatusColor,
  replacementStatus,
} from "~/lib/project-status";
import { STATUS_NAME_MAX } from "~/lib/validators/limits";
import { isDemoRestrictedError } from "~/lib/demo";
import { cn, showErrorToast } from "~/lib/utils";
import type { Translator } from "~/lib/i18n";
import type {
  ProjectData,
  ProjectStatusRow,
} from "~/app/dashboard/teams/[id]/(users)/projects/[pid]/types";

function showStatusError(t: Translator, error: unknown) {
  if (isDemoRestrictedError(error)) {
    showErrorToast(t, "demo.restricted");
  } else if (
    error instanceof TRPCClientError &&
    (error.data as { code?: string } | undefined)?.code ===
      "PRECONDITION_FAILED"
  ) {
    showErrorToast(t, "team.project.statuses.needsBoth");
  } else {
    showErrorToast(t);
  }
}

type StatusPatch = {
  name?: string;
  color?: ProjectStatusColor;
  done?: boolean;
};

function ColorPicker({
  color,
  onChange,
  disabled,
}: {
  color: string;
  onChange: (color: ProjectStatusColor) => void;
  disabled?: boolean;
}) {
  const t = useTranslations("team.project.statuses");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={disabled}>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8 shrink-0"
          aria-label={t("color")}
          title={t("color")}
        >
          <StatusDot color={color} className="size-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="grid min-w-0 grid-cols-4 gap-1 p-1.5"
      >
        {PROJECT_STATUS_COLORS.map((option) => (
          <DropdownMenuItem
            key={option}
            onSelect={() => onChange(option)}
            className="flex size-8 items-center justify-center p-0"
            aria-label={t(`colors.${option}`)}
          >
            <StatusDot color={option} className="size-4" />
            {option === color && (
              <IconCheck
                aria-hidden="true"
                className="absolute size-3 text-white"
                stroke={3}
              />
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function StatusRow({
  status,
  index,
  count,
  taskCount,
  canToggleDone,
  canDelete,
  onMove,
  onUpdate,
  onDelete,
}: {
  status: ProjectStatusRow;
  index: number;
  count: number;
  taskCount: number;
  canToggleDone: boolean;
  canDelete: boolean;
  onMove: (from: number, to: number) => void;
  onUpdate: (data: StatusPatch) => void;
  onDelete: () => void;
}) {
  const t = useTranslations("team.project.statuses");
  const [name, setName] = React.useState(status.name);
  const [savedName, setSavedName] = React.useState(status.name);
  if (status.name !== savedName) {
    setSavedName(status.name);
    setName(status.name);
  }
  const doneId = React.useId();

  const commitName = () => {
    const parsed = statusNameSchema.safeParse(name);
    if (!parsed.success) {
      setName(status.name);
      return;
    }
    if (parsed.data !== status.name) onUpdate({ name: parsed.data });
  };

  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2 sm:flex-nowrap">
      <div className="flex shrink-0 flex-col">
        <button
          type="button"
          className="text-muted-foreground hover:text-foreground disabled:opacity-30"
          disabled={index === 0}
          onClick={() => onMove(index, index - 1)}
          aria-label={t("moveUp", { name: status.name })}
        >
          <IconArrowUp className="size-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="text-muted-foreground hover:text-foreground disabled:opacity-30"
          disabled={index === count - 1}
          onClick={() => onMove(index, index + 1)}
          aria-label={t("moveDown", { name: status.name })}
        >
          <IconArrowDown className="size-3.5" aria-hidden="true" />
        </button>
      </div>
      <ColorPicker
        color={status.color}
        onChange={(color) => onUpdate({ color })}
      />
      <Input
        value={name}
        onChange={(event) => setName(event.target.value)}
        onBlur={commitName}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
        maxLength={STATUS_NAME_MAX}
        aria-label={t("name")}
        className="h-8 min-w-0 flex-1 basis-32"
      />
      <span className="text-muted-foreground w-16 shrink-0 text-right text-xs tabular-nums">
        {t("taskCount", { count: taskCount })}
      </span>
      <div
        className="flex shrink-0 items-center gap-1.5"
        title={canToggleDone ? undefined : t("needsBoth")}
      >
        <Switch
          id={doneId}
          checked={status.done}
          disabled={!canToggleDone}
          onCheckedChange={(done) => onUpdate({ done })}
        />
        <label htmlFor={doneId} className="text-xs">
          {t("done")}
        </label>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="text-muted-foreground hover:text-destructive size-8 shrink-0"
        disabled={!canDelete}
        onClick={onDelete}
        aria-label={t("delete", { name: status.name })}
        title={canDelete ? t("delete", { name: status.name }) : t("needsBoth")}
      >
        <IconTrash aria-hidden="true" />
      </Button>
    </li>
  );
}

/** Dialog to add, rename, recolor, reorder and delete a project's statuses. */
export function StatusSettingsDialog({
  open,
  setOpen,
  project,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  project: ProjectData;
}) {
  const t = useTranslations();
  const utils = api.useUtils();
  const statuses = project.ProjectStatus;
  const [newName, setNewName] = React.useState("");
  const [deleting, setDeleting] = React.useState<ProjectStatusRow | null>(null);

  const taskCounts = React.useMemo(() => {
    const counts = new Map<number, number>();
    for (const task of project.ProjectTask) {
      if (task.statusId !== null) {
        counts.set(task.statusId, (counts.get(task.statusId) ?? 0) + 1);
      }
    }
    return counts;
  }, [project.ProjectTask]);

  const refresh = () => utils.teamProjects.find.invalidate({ id: project.id });
  const mutationOptions = {
    onError: (error: unknown) => showStatusError(t, error),
    onSettled: () => void refresh(),
  };

  const createMutation =
    api.teamProjects.createStatus.useMutation(mutationOptions);
  const updateMutation =
    api.teamProjects.updateStatus.useMutation(mutationOptions);
  const deleteMutation = api.teamProjects.deleteStatus.useMutation({
    ...mutationOptions,
    onSuccess: () => setDeleting(null),
  });
  const reorderMutation =
    api.teamProjects.reorderStatuses.useMutation(mutationOptions);

  const move = (from: number, to: number) => {
    const reordered = [...statuses];
    const [moved] = reordered.splice(from, 1);
    if (!moved) return;
    reordered.splice(to, 0, moved);
    const items = reordered.map((status, order) => ({ id: status.id, order }));

    // show the new order right away
    utils.teamProjects.find.setData({ id: project.id }, (previous) =>
      previous
        ? {
            ...previous,
            ProjectStatus: reordered.map((status, order) => ({
              ...status,
              order,
            })),
          }
        : previous,
    );
    reorderMutation.mutate({ projectId: project.id, items });
  };

  const add = (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = statusNameSchema.safeParse(newName);
    if (!parsed.success) return;
    const used = new Set(statuses.map((status) => status.color));
    const color =
      PROJECT_STATUS_COLORS.find((candidate) => !used.has(candidate)) ?? "gray";
    createMutation.mutate(
      { projectId: project.id, name: parsed.data, color, done: false },
      { onSuccess: () => setNewName("") },
    );
  };

  const requestDelete = (status: ProjectStatusRow) => {
    if ((taskCounts.get(status.id) ?? 0) > 0) {
      setDeleting(status);
    } else {
      deleteMutation.mutate({ id: status.id });
    }
  };

  const replacement = deleting
    ? replacementStatus(statuses, deleting)
    : undefined;

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{t("team.project.statuses.title")}</DialogTitle>
            <DialogDescription>
              {t("team.project.statuses.description")}
            </DialogDescription>
          </DialogHeader>

          <ul className="divide-y" aria-busy={reorderMutation.isPending}>
            {statuses.map((status, index) => {
              const others = statuses.filter(
                (candidate) => candidate.id !== status.id,
              );
              return (
                <StatusRow
                  key={status.id}
                  status={status}
                  index={index}
                  count={statuses.length}
                  taskCount={taskCounts.get(status.id) ?? 0}
                  canToggleDone={hasRequiredStatuses([
                    ...others,
                    { done: !status.done },
                  ])}
                  canDelete={hasRequiredStatuses(others)}
                  onMove={move}
                  onUpdate={(data) =>
                    updateMutation.mutate({ id: status.id, ...data })
                  }
                  onDelete={() => requestDelete(status)}
                />
              );
            })}
          </ul>

          {statuses.length < PROJECT_STATUS_MAX && (
            <form onSubmit={add} className="flex gap-2 border-t pt-4">
              <Input
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
                placeholder={t("team.project.statuses.newPlaceholder")}
                aria-label={t("team.project.statuses.new")}
                maxLength={STATUS_NAME_MAX}
                className="flex-1"
              />
              <Button
                type="submit"
                variant="outline"
                disabled={!newName.trim() || createMutation.isPending}
              >
                <IconPlus aria-hidden="true" />
                {t("common.add")}
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={deleting !== null}
        onOpenChange={(next) => {
          if (!next) setDeleting(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("team.project.statuses.deleteTitle", {
                name: deleting?.name ?? "",
              })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("team.project.statuses.deleteMoves", {
                count: deleting ? (taskCounts.get(deleting.id) ?? 0) : 0,
                target: replacement?.name ?? "",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteMutation.isPending}
              className={cn(buttonVariants({ variant: "destructive" }))}
              onClick={(event) => {
                event.preventDefault();
                if (deleting) deleteMutation.mutate({ id: deleting.id });
              }}
            >
              {t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
