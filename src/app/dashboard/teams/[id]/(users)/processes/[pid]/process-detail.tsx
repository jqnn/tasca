"use client";

import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import React from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  IconCircleCheck,
  IconCircleDashed,
  IconFileTypePdf,
  IconRefresh,
} from "@tabler/icons-react";
import { api, type RouterOutputs } from "~/trpc/react";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Skeleton } from "~/components/ui/skeleton";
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
import { isProcessComplete, processProgress } from "~/lib/process-fields";
import { dateToIsoDate } from "~/lib/validators/project";
import ProcessTasksTable from "~/app/dashboard/teams/[id]/(users)/processes/[pid]/process-tasks";
import ProcessFieldsContainer from "~/app/dashboard/teams/[id]/(users)/processes/[pid]/process-fields";
import { OptionsError } from "~/components/forms/options-error";
import { PageHeader } from "~/components/ui/site-header";
import { StatusBadge } from "~/components/ui/status-badge";
import { TickStrip } from "~/components/ui/tick-strip";
import { DetailSection, CompletionBar } from "~/components/instance/detail";
import {
  AssigneeSelect,
  DueBadge,
  personName,
} from "~/components/instance/process-people";

// react-signature-canvas is heavy and browser-only: load it on demand.
const SignaturePad = dynamic(
  () => import("~/components/instance/signature-pad"),
  {
    ssr: false,
    loading: () => <Skeleton className="h-[400px] w-full rounded-lg" />,
  },
);

type Instance = NonNullable<RouterOutputs["instance"]["find"]>;

/** Assignee and due date; editable while the process is open. */
function ProcessPeople({ instance }: { instance: Instance }) {
  const t = useTranslations();
  const utils = api.useUtils();
  const open = instance.status === "OPEN";
  const members = api.teamMember.findAll.useQuery(
    { id: instance.teamId },
    { enabled: open },
  );
  const mutation = api.instance.updateDetails.useMutation({
    // pending until the process is up to date, so nothing jumps back
    onSuccess: () => utils.instance.find.invalidate({ id: instance.id }),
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
function TemplateChangedNotice({ instance }: { instance: Instance }) {
  const t = useTranslations();
  const utils = api.useUtils();
  const [confirm, setConfirm] = React.useState(false);
  const mutation = api.instance.updateToTemplate.useMutation({
    onSuccess: async () => {
      await utils.instance.find.invalidate({ id: instance.id });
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

export default function ProcessDetail({
  instance: initialInstance,
}: {
  instance: Instance;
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

  const updateMutation = api.instance.updateInstanceState.useMutation();
  const updateSignatureMutation = api.instance.updateSignature.useMutation({
    onSuccess: () =>
      showToast(t("signature.updated.title"), t("signature.updated.message")),
    onError: (error) => showErrorToast(t, error),
  });

  const completed = instance.status === "COMPLETED";
  const fields = [...instance.InstanceField].sort(
    (a, b) => a.order - b.order || a.id - b.id,
  );
  const identity = fields[0]?.value.trim() ? fields[0] : null;
  const { done: doneTasks, total: totalTasks } = processProgress(instance);
  const openTasks = totalTasks - doneTasks;
  const emptyFields = fields.filter((field) => !field.value.trim()).length;
  const ready = isProcessComplete(instance);
  const templateChanged =
    !completed && instance.templateVersion < instance.template.version;

  const creator = instance.createdBy
    ? personName(instance.createdBy)
    : t("common.unknown");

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
          router.push(`/dashboard/teams/${instance.teamId}/processes`);
        },
        onError: (error) => showErrorToast(t, error),
      },
    );
  };

  const remaining = [
    openTasks > 0 && t("team.process.remainingTasks", { count: openTasks }),
    emptyFields > 0 && t("team.process.emptyFields", { count: emptyFields }),
  ].filter(Boolean);

  return (
    <div className="w-full">
      <PageHeader
        back={{
          href: `/dashboard/teams/${instance.teamId}/processes`,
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
            {completed && instance.closedAt
              ? t("team.process.completedAt", {
                  date: format.dateTime(instance.closedAt, {
                    dateStyle: "medium",
                  }),
                })
              : t("team.process.startedBy", {
                  name: creator,
                  date: format.dateTime(instance.createdAt, {
                    dateStyle: "medium",
                  }),
                })}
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

      {templateChanged && <TemplateChangedNotice instance={instance} />}

      <div className="flex flex-col gap-10">
        {fields.length > 0 && (
          <DetailSection
            title={t("team.process.details")}
            hint={completed ? undefined : t("team.process.detailsHint")}
          >
            <ProcessFieldsContainer fields={fields} disabled={completed} />
          </DetailSection>
        )}

        <DetailSection title={t("team.process.tasks")}>
          <ProcessTasksTable
            steps={instance.InstanceTask}
            fields={instance.InstanceField}
            disabled={completed}
          />
        </DetailSection>

        {instance.Signature && (
          <DetailSection title={t("signature.text")}>
            <SignaturePad
              defaultValue={instance.Signature.signature}
              action={(value) => {
                if (!instance.Signature || !value) return;
                updateSignatureMutation.mutate({
                  id: instance.Signature.id,
                  value,
                });
              }}
              disabled={completed}
            />
          </DetailSection>
        )}
      </div>

      {!completed && (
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
    </div>
  );
}
