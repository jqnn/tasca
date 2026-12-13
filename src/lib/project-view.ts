/**
 * How a project's tasks are shown. The choice is kept in a cookie (per
 * browser, for a year), so the server renders the remembered view right away
 * instead of flashing the list first.
 */

export const PROJECT_VIEWS = ["list", "board"] as const;
export type ProjectView = (typeof PROJECT_VIEWS)[number];

export const PROJECT_VIEW_COOKIE = "tasca-project-view";
const ONE_YEAR = 60 * 60 * 24 * 365;

/** The stored view; anything unknown falls back to the list. */
export function parseProjectView(
  value: string | null | undefined,
): ProjectView {
  return value === "board" ? "board" : "list";
}

/** Remembers the view in the browser (client only). */
export function storeProjectView(view: ProjectView) {
  document.cookie = `${PROJECT_VIEW_COOKIE}=${view}; path=/; max-age=${ONE_YEAR}; samesite=lax`;
}
