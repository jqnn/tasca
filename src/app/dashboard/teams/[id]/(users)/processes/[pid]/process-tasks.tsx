"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  IconBan,
  IconDots,
  IconNote,
  IconRotate,
  IconUser,
} from "@tabler/icons-react";
import type { ProcessFieldItem, ProcessTaskItem } from "~/types/api";
import { ChecklistItem } from "~/components/instance/checklist-item";
import { useInstanceStepStatus } from "~/components/instance/task-check";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Textarea } from "~/components/ui/textarea";
import { OptionsError } from "~/components/forms/options-error";
import { useRefreshProcess } from "~/components/instance/use-refresh-process";
import { api } from "~/trpc/react";
import { stepAnchor } from "~/lib/links";
import { isStepVisible } from "~/lib/process-fields";
import { dateToIsoDate } from "~/lib/validators/project";
import { STEP_NOTE_MAX } from "~/lib/validators/limits";
import {
  FormError,
  type SubmitError,
  submitErrorOf,
} from "~/components/forms/form-error";
import {
  AssigneeSelect,
  DueBadge,
  PersonAvatar,
  personName as nameOf,
} from "~/components/instance/process-people";

/** Inline editor of a step's note. */
function NoteEditor({
  step,
  onClose,
}: {
  step: ProcessTaskItem;
  onClose: () => void;
}) {
  const t = useTranslations();
  const refresh = useRefreshProcess();
  const [note, setNote] = React.useState(step.note ?? "");
  const [error, setError] = React.useState<SubmitError | null>(null);
  const mutation = api.instance.updateStepNote.useMutation({
    onSuccess: () => {
      void refresh(step.instanceId);
      onClose();
    },
    onError: (failure) => setError(submitErrorOf(t, failure)),
  });

  return (
    <form
      className="flex flex-col gap-2 pt-1"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        mutation.mutate({ id: step.id, note });
      }}
    >
      <FormError error={error} />
      <Textarea
        autoFocus
        value={note}
        maxLength={STEP_NOTE_MAX}
        onChange={(event) => setNote(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") onClose();
        }}
        aria-label={t("team.process.step.note", { step: step.title })}
        placeholder={t("team.process.step.notePlaceholder")}
        className="min-h-16"
      />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" size="sm" loading={mutation.isPending}>
          {t("team.process.step.saveNote")}
        </Button>
      </div>
    </form>
  );
}

/** Inline editor of who takes care of a step, and until when. */
function PeopleEditor({
  step,
  teamId,
  onClose,
}: {
  step: ProcessTaskItem;
  teamId: number;
  onClose: () => void;
}) {
  const t = useTranslations();
  const refresh = useRefreshProcess();
  const assigneeInputId = React.useId();
  const dueInputId = React.useId();
  const savedDueDate = step.dueDate ? dateToIsoDate(step.dueDate) : "";
  const [assigneeId, setAssigneeId] = React.useState(step.assigneeId);
  const [dueDate, setDueDate] = React.useState(savedDueDate);
  const [error, setError] = React.useState<SubmitError | null>(null);
  const members = api.teamMember.findAll.useQuery({ id: teamId });
  const mutation = api.instance.updateStepDetails.useMutation({
    onSuccess: async () => {
      await refresh(step.instanceId);
      onClose();
    },
    onError: (failure) => setError(submitErrorOf(t, failure)),
  });

  return (
    <form
      className="flex flex-col gap-3 pt-1"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        const newAssignee = assigneeId !== step.assigneeId;
        const newDueDate = dueDate !== savedDueDate;
        if (!newAssignee && !newDueDate) {
          onClose();
          return;
        }
        mutation.mutate({
          id: step.id,
          ...(newAssignee && { assigneeId }),
          ...(newDueDate && { dueDate: dueDate === "" ? null : dueDate }),
        });
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
      <FormError error={error} />
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="flex min-w-48 flex-col gap-1.5">
          <Label htmlFor={assigneeInputId}>{t("team.process.assignee")}</Label>
          <AssigneeSelect
            id={assigneeInputId}
            label={t("team.process.step.assignee", { step: step.title })}
            value={assigneeId}
            current={step.assignee}
            members={members.data}
            onChange={setAssigneeId}
            className="w-full"
          />
          <OptionsError query={members} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={dueInputId}>{t("team.process.dueDate")}</Label>
          <Input
            id={dueInputId}
            type="date"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
            className="w-44"
          />
        </div>
        <div className="ml-auto flex gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" size="sm" loading={mutation.isPending}>
            {t("common.save")}
          </Button>
        </div>
      </div>
    </form>
  );
}

function ProcessStep({
  step,
  teamId,
  number,
  disabled,
}: {
  step: ProcessTaskItem;
  teamId: number;
  number: number;
  disabled: boolean;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const [status, setStatus] = useInstanceStepStatus(step);
  const [editing, setEditing] = React.useState<"people" | "note" | null>(null);
  const skipped = status === "SKIPPED";

  // who settled the step and when; only once the server confirmed it
  const settled = status !== "OPEN" && status === step.status;
  const meta =
    settled && step.completedAt ? (
      <time
        dateTime={step.completedAt.toISOString()}
        title={format.dateTime(step.completedAt, {
          dateStyle: "full",
          timeStyle: "short",
        })}
      >
        {skipped && `${t("team.process.step.skipped")} · `}
        {step.completedBy
          ? t("team.process.step.by", {
              name: nameOf(step.completedBy),
              date: format.dateTime(step.completedAt, {
                day: "2-digit",
                month: "2-digit",
                hour: "2-digit",
                minute: "2-digit",
              }),
            })
          : t("team.process.doneAt", {
              date: format.dateTime(step.completedAt, {
                day: "2-digit",
                month: "2-digit",
                hour: "2-digit",
                minute: "2-digit",
              }),
            })}
      </time>
    ) : skipped ? (
      t("team.process.step.skipped")
    ) : null;

  // once a step is settled, only who did it still matters
  const people =
    status === "OPEN" && (step.assignee ?? step.dueDate) ? (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        {step.assignee && (
          <span className="inline-flex items-center gap-1.5">
            <PersonAvatar name={nameOf(step.assignee)} className="size-5" />
            <span className="sr-only">{t("team.process.assignee")}: </span>
            {nameOf(step.assignee)}
          </span>
        )}
        <DueBadge dueDate={step.dueDate} open={!disabled} />
      </div>
    ) : null;

  const editor = disabled ? null : editing === "note" ? (
    <NoteEditor step={step} onClose={() => setEditing(null)} />
  ) : editing === "people" ? (
    <PeopleEditor
      step={step}
      teamId={teamId}
      onClose={() => setEditing(null)}
    />
  ) : null;

  const note =
    step.note && !(editor && editing === "note") ? (
      <p className="text-muted-foreground bg-muted/60 flex gap-2 rounded-md px-3 py-2 text-sm whitespace-pre-wrap">
        <IconNote className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span className="sr-only">
          {t("team.process.step.note", { step: step.title })}:{" "}
        </span>
        <span className="min-w-0 wrap-anywhere">{step.note}</span>
      </p>
    ) : null;

  const menu = disabled ? null : (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label={t("team.process.step.actions", { step: step.title })}
        >
          <IconDots aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          onSelect={() => setStatus(skipped ? "OPEN" : "SKIPPED")}
        >
          {skipped ? (
            <IconRotate aria-hidden="true" />
          ) : (
            <IconBan aria-hidden="true" />
          )}
          {skipped
            ? t("team.process.step.unskip")
            : t("team.process.step.skip")}
        </DropdownMenuItem>
        {status === "OPEN" && (
          <DropdownMenuItem onSelect={() => setEditing("people")}>
            <IconUser aria-hidden="true" />
            {t("team.process.step.editPeople")}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => setEditing("note")}>
          <IconNote aria-hidden="true" />
          {step.note
            ? t("team.process.step.editNote")
            : t("team.process.step.addNote")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <ChecklistItem
      anchor={stepAnchor(step.id)}
      number={number}
      title={step.title}
      description={step.description}
      people={people}
      checked={status === "COMPLETED"}
      skipped={skipped}
      onCheckedChange={(checked) => setStatus(checked ? "COMPLETED" : "OPEN")}
      disabled={disabled}
      meta={meta}
      aside={menu}
      footer={
        (editor ?? note) && (
          <div className="flex flex-col gap-2">
            {editor}
            {note}
          </div>
        )
      }
    />
  );
}

/**
 * The process' steps as a numbered checklist, in template order. Steps whose
 * condition is not met are left out and counted below the list.
 */
export default function ProcessTasksTable({
  steps,
  teamId,
  fields,
  disabled,
}: {
  steps: ProcessTaskItem[];
  teamId: number;
  fields: ProcessFieldItem[];
  disabled: boolean;
}) {
  const t = useTranslations();
  const sorted = React.useMemo(
    () => [...steps].sort((a, b) => a.order - b.order || a.id - b.id),
    [steps],
  );
  const visible = sorted.filter((step) => isStepVisible(step, fields));
  const hidden = sorted.length - visible.length;

  // The address can name a step. When the process is opened from within the
  // app, its loading state has none, so nothing has scrolled there yet.
  React.useEffect(() => {
    const anchor = window.location.hash.slice(1);
    if (anchor !== "") document.getElementById(anchor)?.scrollIntoView();
  }, []);

  return (
    <div className="flex flex-col gap-2">
      {visible.length === 0 && (
        <p className="text-muted-foreground rounded-lg border border-dashed px-4 py-8 text-center text-sm">
          {t("team.process.noTasks")}
        </p>
      )}
      <ol className="divide-y overflow-hidden rounded-lg border empty:hidden">
        {visible.map((step, index) => (
          <ProcessStep
            key={step.id}
            step={step}
            teamId={teamId}
            number={index + 1}
            disabled={disabled}
          />
        ))}
      </ol>
      {hidden > 0 && (
        <p className="text-muted-foreground text-sm">
          {t("team.process.step.hidden", { count: hidden })}
        </p>
      )}
    </div>
  );
}
