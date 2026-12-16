"use client";

import * as React from "react";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { Loader2Icon } from "lucide-react";
import { IconPencil, IconSend, IconTrash } from "@tabler/icons-react";
import { api, type RouterOutputs } from "~/trpc/react";
import { Button } from "~/components/ui/button";
import { Textarea } from "~/components/ui/textarea";
import { Skeleton } from "~/components/ui/skeleton";
import { EditorAvatar } from "~/app/dashboard/teams/[id]/(users)/projects/[pid]/task-parts";
import { COMMENT_MAX } from "~/lib/validators/limits";
import { isDemoRestrictedError } from "~/lib/demo";
import { cn, showErrorToast, showToast } from "~/lib/utils";
import type { Translator } from "~/lib/i18n";
import {
  nameOf,
  type ProjectTaskRow,
} from "~/app/dashboard/teams/[id]/(users)/projects/[pid]/types";

type Comment = RouterOutputs["taskComment"]["findAll"][number];

function errorToast(t: Translator, error: unknown) {
  if (isDemoRestrictedError(error)) {
    showToast(t("demo.restricted"));
  } else {
    showErrorToast(t);
  }
}

/** Text area with a submit button; Ctrl/Cmd+Enter submits. */
function CommentEditor({
  initial = "",
  label,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: string;
  label: string;
  submitLabel: string;
  onSubmit: (body: string) => Promise<void>;
  onCancel?: () => void;
}) {
  const t = useTranslations();
  const [body, setBody] = React.useState(initial);
  const [pending, setPending] = React.useState(false);
  const blank = body.trim() === "";

  const submit = async () => {
    if (blank || pending) return;
    setPending(true);
    try {
      await onSubmit(body.trim());
      setBody("");
    } finally {
      setPending(false);
    }
  };

  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <Textarea
        value={body}
        maxLength={COMMENT_MAX}
        aria-label={label}
        placeholder={t("team.project.comments.placeholder")}
        className="min-h-16"
        autoFocus={Boolean(onCancel)}
        onChange={(event) => setBody(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            void submit();
          }
          if (event.key === "Escape" && onCancel) onCancel();
        }}
      />
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
            {t("common.cancel")}
          </Button>
        )}
        <Button type="submit" size="sm" disabled={blank || pending}>
          {pending ? (
            <Loader2Icon className="animate-spin" aria-hidden="true" />
          ) : (
            <IconSend aria-hidden="true" />
          )}
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

function CommentItem({
  comment,
  onChanged,
}: {
  comment: Comment;
  onChanged: () => Promise<unknown>;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const [editing, setEditing] = React.useState(false);
  const update = api.taskComment.update.useMutation();
  const remove = api.taskComment.delete.useMutation({
    onSuccess: () => void onChanged(),
    onError: (error) => errorToast(t, error),
  });
  const userName = comment.user ? nameOf(comment.user) : null;
  const name = userName ?? t("common.unknown");
  const edited =
    comment.updatedAt.getTime() - comment.createdAt.getTime() > 1000;

  return (
    <li className="flex gap-3">
      <EditorAvatar name={userName} className="mt-0.5 size-6" />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
          <span className="font-medium">{name}</span>
          <time
            dateTime={comment.createdAt.toISOString()}
            title={format.dateTime(comment.createdAt, {
              dateStyle: "medium",
              timeStyle: "short",
            })}
            className="text-muted-foreground text-xs"
          >
            {format.relativeTime(comment.createdAt, now)}
          </time>
          {edited && (
            <span className="text-muted-foreground text-xs">
              {t("team.project.comments.edited")}
            </span>
          )}
        </p>
        {editing ? (
          <div className="pt-1">
            <CommentEditor
              initial={comment.body}
              label={t("team.project.comments.edit")}
              submitLabel={t("common.save")}
              onCancel={() => setEditing(false)}
              onSubmit={async (body) => {
                try {
                  await update.mutateAsync({ id: comment.id, body });
                  await onChanged();
                  setEditing(false);
                } catch (error) {
                  errorToast(t, error);
                }
              }}
            />
          </div>
        ) : (
          <p className="text-sm break-words whitespace-pre-wrap">
            {comment.body}
          </p>
        )}
      </div>
      {!editing && (comment.canEdit || comment.canDelete) && (
        <div className="-my-1 flex shrink-0 items-start">
          {comment.canEdit && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7"
              aria-label={t("team.project.comments.edit")}
              onClick={() => setEditing(true)}
            >
              <IconPencil aria-hidden="true" />
            </Button>
          )}
          {comment.canDelete && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7"
              aria-label={t("team.project.comments.delete")}
              disabled={remove.isPending}
              onClick={() => remove.mutate({ id: comment.id })}
            >
              <IconTrash aria-hidden="true" />
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

/** Discussion of a task: its comments, oldest first, and a form to add one. */
export function TaskComments({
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
  const { data: comments } = api.taskComment.findAll.useQuery({ id: task.id });
  const create = api.taskComment.create.useMutation();
  const refresh = () => utils.taskComment.findAll.invalidate({ id: task.id });

  return (
    <section
      aria-labelledby={headingId}
      className={cn("grid gap-3", className)}
    >
      <h3 id={headingId} className="font-display text-sm font-semibold">
        {t("team.project.comments.title")}
        {comments && comments.length > 0 && (
          <span className="text-muted-foreground ml-1.5 font-normal tabular-nums">
            {comments.length}
          </span>
        )}
      </h3>

      {!comments ? (
        <Skeleton className="h-12 w-full" aria-busy="true" />
      ) : comments.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          {t("team.project.comments.empty")}
        </p>
      ) : (
        <ul className="grid gap-4">
          {comments.map((comment) => (
            <CommentItem
              key={comment.id}
              comment={comment}
              onChanged={refresh}
            />
          ))}
        </ul>
      )}

      {editable && (
        <CommentEditor
          label={t("team.project.comments.new")}
          submitLabel={t("team.project.comments.send")}
          onSubmit={async (body) => {
            try {
              await create.mutateAsync({ taskId: task.id, body });
              await refresh();
            } catch (error) {
              errorToast(t, error);
              throw error;
            }
          }}
        />
      )}
    </section>
  );
}
