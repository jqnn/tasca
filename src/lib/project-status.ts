/**
 * Configurable task statuses of a project. Pure data and functions, shared by
 * server and client.
 */

export const PROJECT_STATUS_COLORS = [
  "gray",
  "blue",
  "violet",
  "amber",
  "orange",
  "red",
  "green",
  "teal",
] as const;
export type ProjectStatusColor = (typeof PROJECT_STATUS_COLORS)[number];

/** Most statuses a single project may have. */
export const PROJECT_STATUS_MAX = 20;

type DefaultStatus = { color: ProjectStatusColor; done: boolean };

/** Statuses every new project starts with, in this order. */
const DEFAULT_STATUSES: readonly DefaultStatus[] = [
  { color: "gray", done: false },
  { color: "blue", done: false },
  { color: "green", done: true },
];

const DEFAULT_STATUS_NAMES: Record<"en" | "de", readonly string[]> = {
  en: ["Open", "In progress", "Done"],
  de: ["Offen", "In Bearbeitung", "Erledigt"],
};

/**
 * The default statuses with names in the given locale (`de-DE`, `en-US`, …).
 * Names are stored, not translated on display: users rename them freely.
 */
export function defaultProjectStatuses(locale: string) {
  const names = locale.toLowerCase().startsWith("de")
    ? DEFAULT_STATUS_NAMES.de
    : DEFAULT_STATUS_NAMES.en;
  return DEFAULT_STATUSES.map((status, order) => ({
    ...status,
    name: names[order]!,
    order,
  }));
}

type StatusLike = { id: number; order: number; done: boolean };

/** Statuses in display order (by `order`, then by id). */
export function sortStatuses<T extends StatusLike>(statuses: readonly T[]) {
  return [...statuses].sort((a, b) => a.order - b.order || a.id - b.id);
}

/**
 * A project needs at least one open and one done status: ticking a task off
 * (or reopening it) moves it to the first status of the other kind.
 */
export function hasRequiredStatuses(statuses: readonly { done: boolean }[]) {
  return (
    statuses.some((status) => !status.done) &&
    statuses.some((status) => status.done)
  );
}

/** The first status (in display order) that is done / open. */
export function firstStatus<T extends StatusLike>(
  statuses: readonly T[],
  done: boolean,
): T | undefined {
  return sortStatuses(statuses).find((status) => status.done === done);
}

/**
 * Where the tasks of a deleted status go: the first remaining status of the
 * same kind (open/done), so their completion does not change.
 */
export function replacementStatus<T extends StatusLike>(
  statuses: readonly T[],
  removed: T,
): T | undefined {
  const remaining = statuses.filter((status) => status.id !== removed.id);
  return firstStatus(remaining, removed.done) ?? sortStatuses(remaining)[0];
}

/** A day in the viewer's time zone as `YYYY-MM-DD`, comparable with due dates. */
export function localIsoDate(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}
