/** App paths of a team's records, shared by pages, search and e-mails. */

export function processPath(teamId: number, processId: number) {
  return `/dashboard/teams/${teamId}/processes/${processId}`;
}

/** Id of a step's row on the process page. */
export function stepAnchor(stepId: number) {
  return `step-${stepId}`;
}

/** The process page, scrolled to one of its steps. */
export function stepPath(teamId: number, processId: number, stepId: number) {
  return `${processPath(teamId, processId)}#${stepAnchor(stepId)}`;
}

export function projectPath(teamId: number, projectId: number) {
  return `/dashboard/teams/${teamId}/projects/${projectId}`;
}

/** The project page with the task's details opened. */
export function projectTaskPath(
  teamId: number,
  projectId: number,
  taskId: number,
) {
  return `${projectPath(teamId, projectId)}?${TASK_PARAM}=${taskId}`;
}

export function templatePath(teamId: number, templateId: number) {
  return `/dashboard/teams/${teamId}/templates/${templateId}`;
}

/** Search parameter of the project page that opens a task. */
export const TASK_PARAM = "task";

/** Reads the task id of `TASK_PARAM`, or null if there is none. */
export function parseTaskParam(value: string | null) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
