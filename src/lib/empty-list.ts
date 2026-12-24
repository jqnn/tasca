/**
 * Why a list of work items is empty. Each reason needs another message:
 * - `noMatches`: the search found nothing
 * - `allDone`: there are items, but none is open any more
 * - `none`: nothing was ever created
 * - `noneOpen`: nothing is open, and whether anything was completed is unknown
 * - `checking`: nothing is open; still finding out which of the above it is
 */
export type EmptyReason =
  | "noMatches"
  | "allDone"
  | "none"
  | "noneOpen"
  | "checking";

export function emptyReason({
  query,
  scope,
  completed,
}: {
  query: string;
  scope: "open" | "all";
  /** Whether completed items exist; only looked up for the open ones. */
  completed: { status: "pending" | "error" | "success"; any: boolean };
}): EmptyReason {
  if (query.trim() !== "") return "noMatches";
  if (scope === "all") return "none";
  if (completed.status === "pending") return "checking";
  if (completed.status === "error") return "noneOpen";
  return completed.any ? "allDone" : "none";
}
