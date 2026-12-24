"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { IconBan, IconDots, IconNote, IconRotate } from "@tabler/icons-react";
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
import { Textarea } from "~/components/ui/textarea";
import { api } from "~/trpc/react";
import { isStepVisible } from "~/lib/process-fields";
import { STEP_NOTE_MAX } from "~/lib/validators/limits";
import {
  FormError,
  type SubmitError,
  submitErrorOf,
} from "~/components/forms/form-error";
import { personName as nameOf } from "~/components/instance/process-people";

/** Inline editor of a step's note. */
function NoteEditor({
  step,
  onClose,
}: {
  step: ProcessTaskItem;
  onClose: () => void;
}) {
  const t = useTranslations();
  const utils = api.useUtils();
  const [note, setNote] = React.useState(step.note ?? "");
  const [error, setError] = React.useState<SubmitError | null>(null);
  const mutation = api.instance.updateStepNote.useMutation({
    onSuccess: () => {
      void utils.instance.find.invalidate({ id: step.instanceId });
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

function ProcessStep({
  step,
  number,
  disabled,
}: {
  step: ProcessTaskItem;
  number: number;
  disabled: boolean;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const [status, setStatus] = useInstanceStepStatus(step);
  const [editingNote, setEditingNote] = React.useState(false);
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

  const footer = editingNote ? (
    <NoteEditor step={step} onClose={() => setEditingNote(false)} />
  ) : step.note ? (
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
        <DropdownMenuItem onSelect={() => setEditingNote(true)}>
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
      number={number}
      title={step.title}
      description={step.description}
      checked={status === "COMPLETED"}
      skipped={skipped}
      onCheckedChange={(checked) => setStatus(checked ? "COMPLETED" : "OPEN")}
      disabled={disabled}
      meta={meta}
      aside={menu}
      footer={footer}
    />
  );
}

/**
 * The process' steps as a numbered checklist, in template order. Steps whose
 * condition is not met are left out and counted below the list.
 */
export default function ProcessTasksTable({
  steps,
  fields,
  disabled,
}: {
  steps: ProcessTaskItem[];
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
