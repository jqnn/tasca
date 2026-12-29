/**
 * Completion rules shared by server and client. Pure functions.
 */

type Status = "OPEN" | "COMPLETED";

/** A project may be completed once every project task is done. */
export function isProjectComplete(project: {
  ProjectTask: { status: Status }[];
}): boolean {
  return project.ProjectTask.every((task) => task.status === "COMPLETED");
}
