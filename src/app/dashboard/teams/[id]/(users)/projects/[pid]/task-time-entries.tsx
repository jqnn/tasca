"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Loader2Icon } from "lucide-react";
import { IconClockPlus, IconPencil, IconTrash } from "@tabler/icons-react";
import { api, type RouterOutputs } from "~/trpc/react";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Skeleton } from "~/components/ui/skeleton";
import { ConfirmDeleteDialog } from "~/components/dialogs/delete-dialog";
import { localIsoDate } from "~/lib/project-status";
import {
  formatDuration,
  formatDurationInput,
  parseDuration,
  totalMinutes,
} from "~/lib/time-entry";
import { dateToIsoDate } from "~/lib/validators/project";
import { TIME_ENTRY_NOTE_MAX } from "~/lib/validators/limits";
import { isDemoRestrictedError } from "~/lib/demo";
import { cn } from "~/lib/utils";
import { EditorAvatar } from "~/app/dashboard/teams/[id]/(users)/projects/[pid]/task-parts";
import {
  nameOf,
  type ProjectTaskRow,
} from "~/app/dashboard/teams/[id]/(users)/projects/[pid]/types";

type TimeEntry = RouterOutputs["teamProjects"]["findTimeEntries"][number];

type EntryValues = { minutes: number; date: string; note: string | null };

/**
 * Time booked on a task: the total, the entries (newest day first) and, while
 * the project is open, a form to book more. Each entry can be changed by its
 * author or a team administrator (`entry.editable`, decided by the server).
 */
export function TaskTimeEntries({
  task,
  editable,
  className,
}: {
  task: ProjectTaskRow;
  editable: boolean;
  className?: string;
}) {
  const t = useTranslations();
  const utils = api.useUtils();
  const headingId = React.useId();
  const [editingId, setEditingId] = React.useState<number | null>(null);
  const [deleting, setDeleting] = React.useState<TimeEntry | null>(null);

  const { data: entries } = api.teamProjects.findTimeEntries.useQuery({
    id: task.id,
  });

  const refresh = () =>
    Promise.all([
      utils.teamProjects.findTimeEntries.invalidate({ id: task.id }),
      // the tracked time shown in the list and on the board
      utils.teamProjects.find.invalidate({ id: task.projectId }),
    ]);

  const createMutation = api.teamProjects.createTimeEntry.useMutation();
  const updateMutation = api.teamProjects.updateTimeEntry.useMutation();
  const deleteMutation = api.teamProjects.deleteTimeEntry.useMutation();

  // the list total follows the loaded entries, so it is right after a change
  // even before the project is refetched
  const total = entries ? totalMinutes(entries) : task.trackedMinutes;

  return (
    <section
      aria-labelledby={headingId}
      className={cn("grid gap-3", className)}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h3 id={headingId} className="font-display text-sm font-semibold">
          {t("team.project.time.title")}
        </h3>
        {total > 0 && (
          <span className="text-muted-foreground text-sm tabular-nums">
            {t("team.project.time.total", { duration: formatDuration(total) })}
          </span>
        )}
      </div>

      {editable && (
        <TimeEntryForm
          submitLabel={t("team.project.time.add")}
          submitIcon={<IconClockPlus aria-hidden="true" />}
          resetOnSubmit
          onSubmit={async (values) => {
            await createMutation.mutateAsync({ taskId: task.id, ...values });
            await refresh();
          }}
        />
      )}

      {!entries ? (
        <div className="grid gap-2" aria-busy="true">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : entries.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          {t("team.project.time.empty")}
        </p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {entries.map((entry) =>
            editingId === entry.id ? (
              <li key={entry.id} className="p-3">
                <TimeEntryForm
                  initial={entry}
                  submitLabel={t("common.save")}
                  onCancel={() => setEditingId(null)}
                  onSubmit={async (values) => {
                    await updateMutation.mutateAsync({
                      id: entry.id,
                      ...values,
                    });
                    await refresh();
                    setEditingId(null);
                  }}
                />
              </li>
            ) : (
              <TimeEntryRow
                key={entry.id}
                entry={entry}
                onEdit={() => setEditingId(entry.id)}
                onDelete={() => setDeleting(entry)}
              />
            ),
          )}
        </ul>
      )}

      {deleting && (
        <ConfirmDeleteDialog
          open={deleting !== null}
          setOpen={(open) => {
            if (!open) setDeleting(null);
          }}
          mutation={deleteMutation}
          data={{ id: deleting.id }}
          mutationMessages={{
            loading: "team.project.time.deleting",
            success: "team.project.time.deleted",
          }}
          onDelete={() => void refresh()}
        />
      )}
    </section>
  );
}

function TimeEntryRow({
  entry,
  onEdit,
  onDelete,
}: {
  entry: TimeEntry;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const name = entry.user ? nameOf(entry.user) : null;
  const date = format.dateTime(entry.date, {
    dateStyle: "medium",
    // entries are calendar days, stored as midnight UTC
    timeZone: "UTC",
  });

  return (
    <li className="flex items-start gap-3 p-3">
      <EditorAvatar name={name} className="mt-0.5 size-6" />
      <div className="min-w-0 flex-1">
        <p className="text-sm">
          <span className="font-medium">{name ?? t("common.unknown")}</span>
          <span className="text-muted-foreground"> · {date}</span>
        </p>
        {entry.note && (
          <p className="text-muted-foreground text-sm break-words">
            {entry.note}
          </p>
        )}
      </div>
      <span className="font-display shrink-0 text-sm font-semibold whitespace-nowrap tabular-nums">
        {formatDuration(entry.minutes)}
      </span>
      {entry.editable && (
        <div className="-my-1 -mr-1 flex shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7"
            onClick={onEdit}
            aria-label={t("team.project.time.edit", { date })}
            title={t("team.project.time.edit", { date })}
          >
            <IconPencil aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="text-destructive hover:text-destructive size-7"
            onClick={onDelete}
            aria-label={t("team.project.time.delete", { date })}
            title={t("team.project.time.delete", { date })}
          >
            <IconTrash aria-hidden="true" />
          </Button>
        </div>
      )}
    </li>
  );
}

/**
 * Duration, day and note of a time entry. Used to book time and, with
 * `initial`, to change an entry in place.
 */
function TimeEntryForm({
  initial,
  submitLabel,
  submitIcon,
  resetOnSubmit = false,
  onSubmit,
  onCancel,
}: {
  initial?: TimeEntry;
  submitLabel: string;
  submitIcon?: React.ReactNode;
  resetOnSubmit?: boolean;
  onSubmit: (values: EntryValues) => Promise<void>;
  onCancel?: () => void;
}) {
  const t = useTranslations();
  const id = React.useId();
  const durationRef = React.useRef<HTMLInputElement>(null);
  const [duration, setDuration] = React.useState(
    initial ? formatDurationInput(initial.minutes) : "",
  );
  const [date, setDate] = React.useState(
    initial ? dateToIsoDate(initial.date) : localIsoDate(),
  );
  const [note, setNote] = React.useState(initial?.note ?? "");
  const [durationError, setDurationError] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  // editing an entry starts in its duration
  const editing = initial !== undefined;
  React.useEffect(() => {
    if (editing) durationRef.current?.focus();
  }, [editing]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    const minutes = parseDuration(duration);
    if (minutes === null) {
      setDurationError(true);
      durationRef.current?.focus();
      return;
    }
    if (date === "") return;

    setSubmitting(true);
    try {
      await onSubmit({ minutes, date, note: note.trim() || null });
      if (resetOnSubmit) {
        setDuration("");
        setNote("");
        durationRef.current?.focus();
      }
    } catch (caught) {
      setError(
        isDemoRestrictedError(caught)
          ? t("demo.restricted")
          : t("errors.unexpected.message"),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const hintId = `${id}-duration-hint`;

  return (
    <form
      noValidate
      aria-busy={submitting}
      onSubmit={(event) => void handleSubmit(event)}
      className={cn(
        "grid gap-3",
        !editing && "bg-muted/40 rounded-lg border p-3",
      )}
    >
      <div className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)] gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-duration`} className="text-xs">
            {t("team.project.time.duration")}
          </Label>
          <Input
            ref={durationRef}
            id={`${id}-duration`}
            value={duration}
            onChange={(event) => {
              setDuration(event.target.value);
              setDurationError(false);
            }}
            placeholder={t("team.project.time.durationPlaceholder")}
            inputMode="decimal"
            autoComplete="off"
            required
            aria-invalid={durationError || undefined}
            aria-describedby={hintId}
            className="tabular-nums"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-date`} className="text-xs">
            {t("team.project.time.date")}
          </Label>
          <Input
            id={`${id}-date`}
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            required
          />
        </div>
      </div>
      <p
        id={hintId}
        className={cn(
          "-mt-1 text-xs",
          durationError ? "text-destructive" : "text-muted-foreground",
        )}
      >
        {durationError
          ? t("team.project.time.invalidDuration")
          : t("team.project.time.durationHint")}
      </p>
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-note`} className="text-xs">
          {t("team.project.time.note")}
        </Label>
        <Input
          id={`${id}-note`}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder={t("team.project.time.notePlaceholder")}
          maxLength={TIME_ENTRY_NOTE_MAX}
          autoComplete="off"
        />
      </div>
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {error}
      </p>
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="outline" size="sm" onClick={onCancel}>
            {t("common.cancel")}
          </Button>
        )}
        <Button
          type="submit"
          size="sm"
          disabled={submitting || duration.trim() === "" || date === ""}
        >
          {submitting ? (
            <Loader2Icon className="animate-spin" aria-hidden="true" />
          ) : (
            submitIcon
          )}
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
