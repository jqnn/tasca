/**
 * Completion rules shared by server and client. Pure functions, no imports.
 */

type Status = "OPEN" | "COMPLETED";

/** A process may be completed once every task is done and every field filled. */
export function isInstanceComplete(instance: {
  InstanceTask: { status: Status }[];
  InstanceField: { value: string }[];
}): boolean {
  return (
    instance.InstanceTask.every((task) => task.status === "COMPLETED") &&
    instance.InstanceField.every((field) => field.value.trim() !== "")
  );
}

/** A project may be completed once every project task is done. */
export function isProjectComplete(project: {
  ProjectTask: { status: Status }[];
}): boolean {
  return project.ProjectTask.every((task) => task.status === "COMPLETED");
}
