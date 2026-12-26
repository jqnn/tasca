"use client";

import { useRouter } from "next/navigation";
import React from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  IconBan,
  IconCircleCheck,
  IconCircleDashed,
  IconDots,
  IconFileTypePdf,
  IconRefresh,
  IconRotate,
} from "@tabler/icons-react";
import { api } from "~/trpc/react";
import type { ProcessDetail as Process } from "~/types/api";
import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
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
import { showErrorToast, showToast } from "~/lib/utils";
import {
  completionGaps,
  isProcessComplete,
  processProgress,
} from "~/lib/process-fields";
import { dateToIsoDate } from "~/lib/validators/project";
import CancelProcessDialog from "~/app/dashboard/teams/[id]/(users)/processes/(dialogs)/cancel-process";
import ProcessHistory from "~/app/dashboard/teams/[id]/(users)/processes/[pid]/process-history";
import ProcessSignature from "~/app/dashboard/teams/[id]/(users)/processes/[pid]/process-signature";
import ProcessTasksTable from "~/app/dashboard/teams/[id]/(users)/processes/[pid]/process-tasks";
import ProcessFieldsContainer from "~/app/dashboard/teams/[id]/(users)/processes/[pid]/process-fields";
import { OptionsError } from "~/components/forms/options-error";
import { PageHeader } from "~/components/ui/site-header";
import { StatusBadge } from "~/components/ui/status-badge";
import { TickStrip } from "~/components/ui/tick-strip";
import { DetailSection, CompletionBar } from "~/components/instance/detail";
import { useRefreshProcess } from "~/components/instance/use-refresh-process";
import { useProcessListHref } from "~/hooks/use-process-list-href";
import {
  AssigneeSelect,
  DueBadge,
  personName,
} from "~/components/instance/process-people";

/** Assignee and due date; editable while the process is open. */
function ProcessPeople({ instance }: { instance: Process }) {
  const t = useTranslations();
  const refresh = useRefreshProcess();
  const open = instance.status === "OPEN";
  const members = api.teamMember.findAll.useQuery(
    { id: instance.teamId },
    { enabled: open },
  );
  const mutation = api.instance.updateDetails.useMutation({
    // pending until the process is up to date, so nothing jumps back
    onSuccess: () => refresh(instance.id),
    onError: (error) => showErrorToast(t, error),
  });
  // show the new choice right away; it falls back when saving fails
  const draft = mutation.isPending ? mutation.variables : null;
  const due =
    draft?.dueDate !== undefined
      ? (draft.dueDate ?? "")
      : instance.dueDate
        ? dateToIsoDate(instance.dueDate)
        : "";

  if (!open) {
    if (!instance.assignee && !instance.dueDate) return null;
    return (
      <p className="text-muted-foreground mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        {instance.assignee && (
          <span>
            {t("team.process.assignee")}:{" "}
            <span className="text-foreground">
              {personName(instance.assignee)}
            </span>
          </span>
        )}
        <DueBadge dueDate={instance.dueDate} open={false} />
      </p>
    );
  }

  return (
    <div className="mt-5 flex flex-wrap items-end gap-x-4 gap-y-3">
      <div className="flex min-w-48 flex-col gap-1.5">
        <Label htmlFor="process-assignee">{t("team.process.assignee")}</Label>
        <AssigneeSelect
          id="process-assignee"
          label={t("team.process.changeAssignee")}
          value={
            draft?.assigneeId !== undefined
              ? draft.assigneeId
              : instance.assigneeId
          }
          current={instance.assignee}
          members={members.data}
          disabled={mutation.isPending}
          onChange={(assigneeId) =>
            mutation.mutate({ id: instance.id, assigneeId })
          }
          className="w-full"
        />
        <OptionsError query={members} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="process-due">{t("team.process.dueDate")}</Label>
        <Input
          id="process-due"
          type="date"
          value={due}
          className="w-44"
          disabled={mutation.isPending}
          onChange={(event) =>
            mutation.mutate({
              id: instance.id,
              dueDate: event.target.value === "" ? null : event.target.value,
            })
          }
        />
      </div>
      <DueBadge dueDate={instance.dueDate} open className="mb-2.5" />
    </div>
  );
}

/** Offers to bring the process up to its changed template. */
function TemplateChangedNotice({ instance }: { instance: Process }) {
  const t = useTranslations();
  const refresh = useRefreshProcess();
  const [confirm, setConfirm] = React.useState(false);
  const mutation = api.instance.updateToTemplate.useMutation({
    onSuccess: async () => {
      await refresh(instance.id);
      showToast(t("team.process.templateChanged.done"));
      setConfirm(false);
    },
    onError: (error) => showErrorToast(t, error),
  });

  return (
    <aside className="bg-signal-soft/60 border-signal/40 mb-8 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border p-4">
      <div className="min-w-0 flex-1 basis-72">
        <p className="font-medium">{t("team.process.templateChanged.title")}</p>
        <p className="text-muted-foreground text-sm">
          {t("team.process.templateChanged.message")}
        </p>
      </div>
      <Button variant="outline" onClick={() => setConfirm(true)}>
        <IconRefresh aria-hidden="true" />
        {t("team.process.templateChanged.action")}
      </Button>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("team.process.templateChanged.confirmTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("team.process.templateChanged.message")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              loading={mutation.isPending}
              onClick={(event) => {
                event.preventDefault();
                mutation.mutate({ id: instance.id });
              }}
            >
              {t("team.process.templateChanged.action")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </aside>
  );
}

/** Asks before a closed process goes back to the open ones. */
function ReopenProcessDialog({
  instance,
  open,
  setOpen,
}: {
  instance: Process;
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  const t = useTranslations();
  const refresh = useRefreshProcess();
  const mutation = api.instance.updateInstanceState.useMutation({
    onSuccess: async () => {
      await refresh(instance.id);
      showToast(t("team.process.reopen.done"));
      setOpen(false);
    },
    onError: (error) => showErrorToast(t, error),
  });

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("team.process.reopen.title")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("team.process.reopen.description")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            loading={mutation.isPending}
            onClick={(event) => {
              event.preventDefault();
              mutation.mutate({ id: instance.id, value: "OPEN" });
            }}
          >
            {t("team.process.reopen.action")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export default function ProcessDetail({
  instance: initialInstance,
}: {
  instance: Process;
}) {
  // server-rendered data seeds the query cache so invalidations refresh it
  const { data } = api.instance.find.useQuery(
    { id: initialInstance.id },
    { initialData: initialInstance },
  );
  const instance = data ?? initialInstance;
  const t = useTranslations();
  const format = useFormatter();
  const router = useRouter();
  const listHref = useProcessListHref(instance.teamId);

  const updateMutation = api.instance.updateInstanceState.useMutation();
  const [dialog, setDialog] = React.useState<"cancel" | "reopen" | null>(null);
  const closeDialog = (open: boolean) => {
    if (!open) setDialog(null);
  };

  const closed = instance.status !== "OPEN";
  const fields = [...instance.InstanceField].sort(
    (a, b) => a.order - b.order || a.id - b.id,
  );
  const identity = fields[0]?.value.trim() ? fields[0] : null;
  const { done: doneTasks, total: totalTasks } = processProgress(instance);
  const gaps = completionGaps(instance, instance.Signature?.signature === null);
  const ready = isProcessComplete(gaps);
  const templateChanged =
    !closed && instance.templateVersion < instance.template.version;

  /** Who started, completed or cancelled the process, and when. */
  const summary = () => {
    const date = (value: Date) =>
      format.dateTime(value, { dateStyle: "medium" });
    if (!instance.closedAt) {
      return t("team.process.startedBy", {
        name: instance.createdBy
          ? personName(instance.createdBy)
          : t("common.unknown"),
        date: date(instance.createdAt),
      });
    }
    const event = instance.status === "CANCELLED" ? "cancelled" : "completed";
    return instance.closedBy
      ? t(`team.process.${event}By`, {
          name: personName(instance.closedBy),
          date: date(instance.closedAt),
        })
      : t(`team.process.${event}At`, { date: date(instance.closedAt) });
  };

  const handleDone = () => {
    if (!ready) {
      showToast(t("common.error"), t("team.mark-as-done.process.not-done"));
      return;
    }

    updateMutation.mutate(
      { id: instance.id, value: "COMPLETED" },
      {
        onSuccess: () => {
          showToast(
            t("team.mark-as-done.process.success.title"),
            t("team.mark-as-done.process.success.message"),
          );
          router.push(listHref);
        },
        onError: (error) => showErrorToast(t, error),
      },
    );
  };

  const remaining = [
    gaps.steps > 0 && t("team.process.remainingTasks", { count: gaps.steps }),
    gaps.fields > 0 && t("team.process.emptyFields", { count: gaps.fields }),
    gaps.signature && t("team.process.signatureMissing"),
  ].filter(Boolean);

  return (
    <div className="w-full">
      <PageHeader
        back={{
          href: listHref,
          label: t("team.navigation.processes"),
        }}
        title={identity ? identity.value : instance.template.name}
        description={
          <>
            {identity && (
              <span className="text-foreground font-medium wrap-anywhere">
                {instance.template.name}.{" "}
              </span>
            )}
            {summary()}
          </>
        }
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge status={instance.status} />
            <Button variant="outline" size="sm" asChild>
              <a
                href={`/api/processes/${instance.id}/pdf`}
                download
                aria-label={t("team.process.downloadPdfLabel")}
                title={t("team.process.downloadPdfLabel")}
              >
                <IconFileTypePdf aria-hidden="true" />
                {t("team.process.downloadPdf")}
              </a>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  className="size-8"
                  aria-label={t("team.process.actions")}
                  title={t("team.process.actions")}
                >
                  <IconDots aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {closed ? (
                  <DropdownMenuItem onSelect={() => setDialog("reopen")}>
                    <IconRotate aria-hidden="true" />
                    {t("team.process.reopen.menu")}
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => setDialog("cancel")}
                  >
                    <IconBan aria-hidden="true" />
                    {t("team.process.cancel.menu")}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        }
      >
        <ProcessPeople instance={instance} />
        <div className="mt-6 flex items-center gap-4">
          <TickStrip
            size="lg"
            done={doneTasks}
            total={totalTasks}
            label={t("components.progress.tasks", {
              done: doneTasks,
              total: totalTasks,
            })}
            className="flex-1"
          />
          <span
            aria-hidden="true"
            className="font-display text-sm font-semibold whitespace-nowrap tabular-nums"
          >
            {doneTasks} / {totalTasks}
          </span>
        </div>
      </PageHeader>

      {instance.status === "CANCELLED" && (
        <aside className="bg-muted/60 mb-8 rounded-xl border p-4">
          <p className="font-medium">{t("team.process.cancel.closed")}</p>
          <p className="text-muted-foreground mt-0.5 text-sm wrap-anywhere whitespace-pre-line">
            {instance.cancelReason}
          </p>
        </aside>
      )}

      {templateChanged && <TemplateChangedNotice instance={instance} />}

      <div className="flex flex-col gap-10">
        {fields.length > 0 && (
          <DetailSection
            title={t("team.process.details")}
            hint={closed ? undefined : t("team.process.detailsHint")}
          >
            <ProcessFieldsContainer fields={fields} disabled={closed} />
          </DetailSection>
        )}

        <DetailSection title={t("team.process.tasks")}>
          <ProcessTasksTable
            steps={instance.InstanceTask}
            teamId={instance.teamId}
            fields={instance.InstanceField}
            disabled={closed}
          />
        </DetailSection>

        {instance.Signature && (
          <DetailSection title={t("signature.text")}>
            <ProcessSignature
              process={instance}
              signature={instance.Signature}
            />
          </DetailSection>
        )}

        <DetailSection title={t("team.process.history.title")}>
          <ProcessHistory process={instance} />
        </DetailSection>
      </div>

      {!closed && (
        <CompletionBar
          icon={
            ready ? (
              <IconCircleCheck className="text-primary" />
            ) : (
              <IconCircleDashed className="text-signal" />
            )
          }
          message={ready ? t("team.process.ready") : remaining.join(", ")}
          action={
            <Button
              onClick={handleDone}
              // until the list has opened
              loading={updateMutation.isPending || updateMutation.isSuccess}
              variant={ready ? "default" : "outline"}
            >
              {t("team.process.complete")}
            </Button>
          }
        />
      )}

      {dialog === "cancel" && (
        <CancelProcessDialog
          processId={instance.id}
          open={true}
          setOpen={closeDialog}
        />
      )}
      {dialog === "reopen" && (
        <ReopenProcessDialog
          instance={instance}
          open={true}
          setOpen={closeDialog}
        />
      )}
    </div>
  );
}
