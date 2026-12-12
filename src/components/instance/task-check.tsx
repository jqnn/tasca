"use client";

import * as React from "react";
import { api } from "~/trpc/react";
import { showErrorToast } from "~/lib/utils";
import type { InstanceStatus } from "@prisma/client";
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

/**
 * Checked state of a process task. Ticking updates the UI right away and
 * rolls back if the server rejects the change.
 */
export function useInstanceTaskCheck(task: {
  id: number;
  instanceId: number;
  status: InstanceStatus;
}) {
  const t = useTranslations();
  const utils = api.useUtils();
  const [status, setStatus] = useSyncedStatus(task.status);

  const { mutate } = api.instance.updateState.useMutation({
    onError: () => {
      setStatus(task.status);
      showErrorToast(t);
    },
    onSuccess: (data) => {
      setStatus(data.status);
    },
    onSettled: () => {
      void utils.instance.find.invalidate({ id: task.instanceId });
    },
  });

  const setChecked = (checked: boolean) => {
    setStatus(checked ? "COMPLETED" : "OPEN");
    mutate({ id: task.id, value: checked });
  };

  return [status === "COMPLETED", setChecked] as const;
}

/** Checked state of a project task, with the same optimistic behaviour. */
export function useProjectTaskCheck(task: {
  id: number;
  projectId: number;
  status: InstanceStatus;
}) {
  const t = useTranslations();
  const utils = api.useUtils();
  const [status, setStatus] = useSyncedStatus(task.status);

  const { mutate } = api.teamProjects.updateState.useMutation({
    onError: () => {
      setStatus(task.status);
      showErrorToast(t);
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
