"use client";

import * as React from "react";
import { api } from "~/trpc/react";

/** Reloads a process and its history once something about it has changed. */
export function useRefreshProcess() {
  const utils = api.useUtils();
  return React.useCallback(
    (id: number) =>
      Promise.all([
        utils.instance.find.invalidate({ id }),
        utils.instance.history.invalidate({ id }),
      ]),
    [utils],
  );
}
