"use client";

import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import React from "react";
import { api, type RouterOutputs } from "~/trpc/react";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { isTaskDone, showErrorToast, showToast } from "~/lib/utils";
import ProcessTasksTable from "~/app/dashboard/teams/[id]/(users)/processes/[pid]/process-tasks";
import ProcessFieldsContainer from "~/app/dashboard/teams/[id]/(users)/processes/[pid]/process-fields";
import { useTranslations } from "next-intl";

// react-signature-canvas is heavy and browser-only: load it on demand.
const SignaturePad = dynamic(
  () => import("~/components/instance/signature-pad"),
  {
    ssr: false,
    loading: () => <Skeleton className="mt-4 h-48 w-full" />,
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
  const router = useRouter();

  const updateMutation = api.instance.updateInstanceState.useMutation();
  const updateSignatureMutation = api.instance.updateSignature.useMutation({
    onMutate: () =>
      showToast(t("signature.updating.title"), t("signature.updating.message")),
    onSuccess: () =>
      showToast(t("signature.updated.title"), t("signature.updated.message")),
    onError: () => showErrorToast(t),
  });

  const handleDone = () => {
    if (!isTaskDone(instance)) {
      showToast(t("common.error"), t("team.process.mark-as-done.not-done"));
      return;
    }

    showToast(
      t("team.mark-as-done.process.loading.title"),
      t("team.mark-as-done.process.loading.message"),
    );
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

  return (
    <>
      <h1 className={"mr-auto mb-4 font-bold"}>
        {t("team.common.process")} - {instance.template.name}
      </h1>

      <ProcessFieldsContainer
        instances={instance.InstanceField}
        disabled={instance.status == "COMPLETED"}
      />
      <ProcessTasksTable
        instances={instance.InstanceTask}
        disabled={instance.status == "COMPLETED"}
      />

      {instance.template.needsSignature && (
        <SignaturePad
          t={t}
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
          disabled={instance.status == "COMPLETED"}
        />
      )}

      {instance.status == "OPEN" && (
        <div className={"mt-4"}>
          <Button variant={"default"} onClick={handleDone}>
            {t("team.common.mark-as-done")}
          </Button>
        </div>
      )}
    </>
  );
}
