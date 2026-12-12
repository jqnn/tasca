"use client";

import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { IconCircleCheck, IconCircleDashed } from "@tabler/icons-react";
import { api, type RouterOutputs } from "~/trpc/react";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { isTaskDone, showErrorToast, showToast } from "~/lib/utils";
import ProcessTasksTable from "~/app/dashboard/teams/[id]/(users)/processes/[pid]/process-tasks";
import ProcessFieldsContainer from "~/app/dashboard/teams/[id]/(users)/processes/[pid]/process-fields";
import { PageHeader } from "~/components/ui/site-header";
import { StatusBadge } from "~/components/ui/status-badge";
import { TickStrip } from "~/components/ui/tick-strip";
import { DetailSection, CompletionBar } from "~/components/instance/detail";

// react-signature-canvas is heavy and browser-only: load it on demand.
const SignaturePad = dynamic(
  () => import("~/components/instance/signature-pad"),
  {
    ssr: false,
    loading: () => <Skeleton className="h-[400px] w-full rounded-lg" />,
  },
);

type Instance = NonNullable<RouterOutputs["instance"]["find"]>;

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
    onError: () => showErrorToast(t),
  });

  const completed = instance.status === "COMPLETED";
  const fields = [...instance.InstanceField].sort(
    (a, b) => a.field.order - b.field.order,
  );
  const identity = fields[0]?.value.trim() ? fields[0] : null;
  const totalTasks = instance.InstanceTask.length;
  const doneTasks = instance.InstanceTask.filter(
    (task) => task.status === "COMPLETED",
  ).length;
  const openTasks = totalTasks - doneTasks;
  const emptyFields = fields.filter((field) => !field.value.trim()).length;
  const ready = isTaskDone(instance);

  const creator = instance.createdBy
    ? (instance.createdBy.displayName ?? instance.createdBy.userName)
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
        onError: () => {
          showErrorToast(t);
        },
      },
    );
  };

  const remaining = [
    openTasks > 0 && t("team.process.remainingTasks", { count: openTasks }),
    emptyFields > 0 && t("team.process.emptyFields", { count: emptyFields }),
  ].filter(Boolean);

  return (
    <div className="mx-auto w-full max-w-3xl">
      <PageHeader
        back={{
          href: `/dashboard/teams/${instance.teamId}/processes`,
          label: t("team.navigation.processes"),
        }}
        title={identity ? identity.value : instance.template.name}
        description={
          <>
            {identity && (
              <span className="text-foreground font-medium">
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
        actions={<StatusBadge status={instance.status} />}
      >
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

      <div className="flex flex-col gap-10">
        {fields.length > 0 && (
          <DetailSection
            title={t("team.process.details")}
            hint={completed ? undefined : t("team.process.detailsHint")}
          >
            <ProcessFieldsContainer
              instances={instance.InstanceField}
              disabled={completed}
            />
          </DetailSection>
        )}

        <DetailSection title={t("team.process.tasks")}>
          <ProcessTasksTable
            instances={instance.InstanceTask}
            disabled={completed}
          />
        </DetailSection>

        {instance.template.needsSignature && (
          <DetailSection title={t("signature.text")}>
            <SignaturePad
              defaultValue={
                instance.Signature ? instance.Signature.signature : null
              }
              action={(value) => {
                if (instance.Signature == null) return;
                if (!value) return;

                updateSignatureMutation.mutate({
                  id: instance.Signature.id,
                  value: value,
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
              disabled={updateMutation.isPending}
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
