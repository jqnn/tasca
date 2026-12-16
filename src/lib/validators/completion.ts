/**
 * Completion rules shared by server and client. Pure functions.
 */

type Status = "OPEN" | "COMPLETED";

/**
 * A process may be completed once every step that applies is completed or
 * not applicable and every field is filled (see `~/lib/process-fields`).
 */
export { isProcessComplete as isInstanceComplete } from "~/lib/process-fields";

/** A project may be completed once every project task is done. */
export function isProjectComplete(project: {
  ProjectTask: { status: Status }[];
}): boolean {
  return project.ProjectTask.every((task) => task.status === "COMPLETED");
}
