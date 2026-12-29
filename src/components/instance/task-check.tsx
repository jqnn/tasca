"use client";

import * as React from "react";
import { api } from "~/trpc/react";
import { showErrorToast } from "~/lib/utils";
import type { InstanceStatus, StepStatus } from "@prisma/client";
import { useTranslations } from "next-intl";
import { useRefreshProcess } from "~/components/instance/use-refresh-process";

/**
 * Local copy of a status prop that is reset whenever the prop itself changes
 * (e.g. after the parent query was refetched).
 */
function useSyncedStatus<S extends string>(status: S) {
  const [current, setCurrent] = React.useState(status);
  const [previous, setPrevious] = React.useState(status);
  if (status !== previous) {
    setPrevious(status);
    setCurrent(status);
  }
  return [current, setCurrent] as const;
}

/**
 * State of a process step (open, completed or not applicable). Changes show
 * right away and roll back if the server rejects them.
 */
export function useInstanceStepStatus(task: {
  id: number;
  instanceId: number;
  status: StepStatus;
}) {
  const t = useTranslations();
  const refresh = useRefreshProcess();
  const [status, setStatus] = useSyncedStatus<StepStatus>(task.status);

  const { mutate } = api.instance.updateStepStatus.useMutation({
    onError: (error) => {
      setStatus(task.status);
      showErrorToast(t, error);
    },
    onSuccess: (data) => {
      setStatus(data.status);
    },
    onSettled: () => {
      void refresh(task.instanceId);
    },
  });

  const change = (next: StepStatus) => {
    setStatus(next);
    mutate({ id: task.id, status: next });
  };

  return [status, change] as const;
}

/** Checked state of a project task, with the same optimistic behaviour. */
export function useProjectTaskCheck(task: {
  id: number;
  projectId: number;
  status: InstanceStatus;
}) {
  const t = useTranslations();
  const utils = api.useUtils();
  const [status, setStatus] = useSyncedStatus<InstanceStatus>(task.status);

  const { mutate } = api.teamProjects.updateState.useMutation({
    onError: (error) => {
      setStatus(task.status);
      showErrorToast(t, error);
    },
    onSuccess: (data) => {
      setStatus(data.status);
    },
    onSettled: () => {
      void utils.teamProjects.find.invalidate({ id: task.projectId });
    },
  });

  const setChecked = (checked: boolean) => {
    setStatus(checked ? "COMPLETED" : "OPEN");
    mutate({ id: task.id, value: checked });
  };

  return [status === "COMPLETED", setChecked] as const;
}
