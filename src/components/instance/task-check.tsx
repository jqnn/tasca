"use client";

import * as React from "react";
import { api } from "~/trpc/react";
import { showErrorToast } from "~/lib/utils";
import type { InstanceStatus, InstanceTask, ProjectTask } from "@prisma/client";
import { Checkbox } from "~/components/ui/checkbox";
import type { CheckedState } from "@radix-ui/react-checkbox";
import { useTranslations } from "next-intl";

/**
 * Local copy of a status prop that is reset whenever the prop itself changes
 * (e.g. after the parent query was refetched).
 */
function useSyncedStatus(status: InstanceStatus) {
  const [current, setCurrent] = React.useState(status);
  const [previous, setPrevious] = React.useState(status);
  if (status !== previous) {
    setPrevious(status);
    setCurrent(status);
  }
  return [current, setCurrent] as const;
}

export function TaskCheck({
  instance,
  disabled,
}: {
  instance: InstanceTask;
  disabled: boolean;
}) {
  const t = useTranslations();
  const utils = api.useUtils();
  const [status, setStatus] = useSyncedStatus(instance.status);

  const updateMutation = api.instance.updateState.useMutation({
    onError: () => {
      showErrorToast(t);
    },
    onSuccess: (data) => {
      setStatus(data.status);
      void utils.instance.find.invalidate({ id: instance.instanceId });
    },
  });

  const handleCheckedChange = (value: CheckedState) => {
    const checked = value as boolean;

    updateMutation.mutate({
      id: instance.id,
      value: checked,
    });
  };

  return (
    <div className={"flex justify-center"}>
      <Checkbox
        checked={status == "COMPLETED"}
        disabled={disabled}
        onCheckedChange={handleCheckedChange}
      />
    </div>
  );
}

export function ProjectTaskCheck({ task }: { task: ProjectTask }) {
  const t = useTranslations();
  const utils = api.useUtils();
  const [status, setStatus] = useSyncedStatus(task.status);

  const updateMutation = api.teamProjects.updateState.useMutation({
    onError: () => {
      showErrorToast(t);
    },
    onSuccess: (data) => {
      setStatus(data.status);
      void utils.teamProjects.find.invalidate({ id: task.projectId });
    },
  });

  const handleCheckedChange = (value: CheckedState) => {
    const checked = value as boolean;

    updateMutation.mutate({
      id: task.id,
      value: checked,
    });
  };

  return (
    <div className={"flex justify-center"}>
      <Checkbox
        checked={status == "COMPLETED"}
        onCheckedChange={handleCheckedChange}
      />
    </div>
  );
}
