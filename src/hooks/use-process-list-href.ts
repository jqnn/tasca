"use client";

import * as React from "react";

/** From the data or, before it is loaded, from the address. */
type TeamId = number | string;

const storageKey = (teamId: TeamId) => `tasca.processes.${teamId}`;

/** Remembers the filters of a team's process list for the way back to it. */
export function rememberProcessFilters(teamId: TeamId, query: string) {
  try {
    window.sessionStorage.setItem(storageKey(teamId), query);
  } catch {
    // storage is turned off: the list opens without filters
  }
}

function recall(teamId: TeamId) {
  try {
    return window.sessionStorage.getItem(storageKey(teamId)) ?? "";
  } catch {
    return "";
  }
}

const subscribeNever = () => () => undefined;

/** The process list of a team, filtered as it was last seen in this tab. */
export function useProcessListHref(teamId: TeamId) {
  const query = React.useSyncExternalStore(
    subscribeNever,
    () => recall(teamId),
    () => "",
  );
  return `/dashboard/teams/${teamId}/processes${query === "" ? "" : `?${query}`}`;
}
