"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useFormatter, useTranslations } from "next-intl";
import { Loader2Icon } from "lucide-react";
import { IconTrash } from "@tabler/icons-react";
import type { z } from "zod";
import { api } from "~/trpc/react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "~/components/ui/sheet";
import { Button } from "~/components/ui/button";
import { Form } from "~/components/ui/form";
import { createZodErrorMap } from "~/components/forms/error-map";
import {
  type ProjectTaskFormInput,
  projectTaskFormSchema,
} from "~/components/forms/schemas";
import { ConfirmDeleteDialog } from "~/components/dialogs/delete-dialog";
import { dateToIsoDate } from "~/lib/validators/project";
import { isDemoRestrictedError } from "~/lib/demo";
import { showToast } from "~/lib/utils";
import { ProjectTaskFields } from "~/app/dashboard/teams/[id]/(users)/projects/[pid]/task-fields";
import { TaskTimeEntries } from "~/app/dashboard/teams/[id]/(users)/projects/[pid]/task-time-entries";
import { TaskComments } from "~/app/dashboard/teams/[id]/(users)/projects/[pid]/task-comments";
import type {
  Members,
  ProjectStatusRow,
  ProjectTaskRow,
} from "~/app/dashboard/teams/[id]/(users)/projects/[pid]/types";

function formValuesOf(task: ProjectTaskRow): ProjectTaskFormInput {
  return {
    task: task.task,
    description: task.description ?? "",
    statusId: task.statusId ? String(task.statusId) : "",
    editorId: task.editorId ? String(task.editorId) : "none",
    dueDate: task.dueDate ? dateToIsoDate(task.dueDate) : "",
  };
}

/**
 * Side panel with all details of a task. Open projects can edit the task
 * here; completed projects show it read-only.
 */
export function TaskSheet({
  task,
  statuses,
  members,
  editable,
  onOpenChange,
}: {
  task: ProjectTaskRow | null;
  statuses: ProjectStatusRow[];
  members: Members | undefined;
  editable: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations();

  return (
    <Sheet open={task !== null} onOpenChange={onOpenChange}>
      <SheetContent
        className="w-full gap-0 overflow-y-auto sm:max-w-lg"
        // focus the panel itself instead of the (then fully selected) title,
        // so typing right away cannot overwrite it by accident
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement | null)?.focus();
        }}
      >
        {task && (
          <TaskSheetForm
            // a fresh form per task, so values never leak between tasks
            key={task.id}
            task={task}
            statuses={statuses}
            members={members}
            editable={editable}
            onClose={() => onOpenChange(false)}
          />
        )}
        {!task && (
          <SheetTitle className="sr-only">{t("team.common.task")}</SheetTitle>
        )}
      </SheetContent>
    </Sheet>
  );
}

function TaskSheetForm({
  task,
  statuses,
  members,
  editable,
  onClose,
}: {
  task: ProjectTaskRow;
  statuses: ProjectStatusRow[];
  members: Members | undefined;
  editable: boolean;
  onClose: () => void;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const utils = api.useUtils();
  const errorMap = React.useMemo(() => createZodErrorMap(t), [t]);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  // the footer's save button sits outside the form, next to the time entries
  const formId = React.useId();

  const form = useForm<
    ProjectTaskFormInput,
    unknown,
    z.output<typeof projectTaskFormSchema>
  >({
    resolver: zodResolver(projectTaskFormSchema, { error: errorMap }),
    defaultValues: formValuesOf(task),
  });
  const { isSubmitting, isDirty, errors } = form.formState;

  // pick up changes made elsewhere (e.g. the checkbox in the list) as long as
  // nothing was edited here
  React.useEffect(() => {
    if (!form.formState.isDirty) {
      form.reset(formValuesOf(task));
    }
  }, [task, form]);

  const updateMutation = api.teamProjects.updateTask.useMutation();
  const deleteMutation = api.teamProjects.deleteTask.useMutation();

  const handleSubmit = form.handleSubmit(async (values) => {
    try {
      await updateMutation.mutateAsync({ id: task.id, ...values });
      form.reset(form.getValues());
      showToast(
        t("team.project.task.saved.title"),
        t("team.project.task.saved.message"),
      );
    } catch (error) {
      form.setError("root", {
        message: isDemoRestrictedError(error)
          ? t("demo.restricted")
          : t("errors.unexpected.message"),
      });
    } finally {
      await utils.teamProjects.find.invalidate({ id: task.projectId });
    }
  });

  return (
    <>
      <SheetHeader className="border-b pr-12">
        <SheetTitle className="font-display text-lg break-words">
          {task.task}
        </SheetTitle>
        <SheetDescription>
          {t("team.project.task.createdAt", {
            date: format.dateTime(task.createdAt, { dateStyle: "medium" }),
          })}
        </SheetDescription>
      </SheetHeader>

      <Form {...form}>
        <form
          id={formId}
          noValidate
          aria-busy={isSubmitting}
          onSubmit={(event) => void handleSubmit(event)}
          className="grid gap-4 p-4"
        >
          <ProjectTaskFields
            control={form.control}
            statuses={statuses}
            members={members}
            disabled={!editable}
          />
          <p role="alert" className="text-destructive text-sm empty:hidden">
            {errors.root?.message}
          </p>
        </form>
      </Form>

      <TaskComments task={task} editable={editable} className="border-t p-4" />

      <TaskTimeEntries
        task={task}
        editable={editable}
        className="border-t p-4"
      />

      {editable && (
        <SheetFooter className="bg-background sticky bottom-0 mt-auto flex-row items-center border-t">
          <Button
            type="button"
            variant="ghost"
            className="text-destructive hover:text-destructive mr-auto"
            onClick={() => setConfirmDelete(true)}
          >
            <IconTrash aria-hidden="true" />
            {t("common.delete")}
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            {t("common.close")}
          </Button>
          <Button
            type="submit"
            form={formId}
            disabled={isSubmitting || !isDirty}
          >
            {isSubmitting && (
              <Loader2Icon className="animate-spin" aria-hidden="true" />
            )}
            {t("common.save")}
          </Button>
        </SheetFooter>
      )}

      {confirmDelete && (
        <ConfirmDeleteDialog
          open={confirmDelete}
          setOpen={setConfirmDelete}
          mutation={deleteMutation}
          data={{ id: task.id }}
          onDelete={() => {
            onClose();
            void utils.teamProjects.find.invalidate({ id: task.projectId });
          }}
        />
      )}
    </>
  );
}
