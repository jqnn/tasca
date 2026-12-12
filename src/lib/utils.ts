import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { toast } from "sonner";
import type {
  FieldType,
  InstanceStatus,
  ProjectTask,
  Role,
  TeamRole,
} from "@prisma/client";
import type { MessageKey, Translator as TranslationFunction } from "~/lib/i18n";
import {
  isInstanceComplete,
  isProjectComplete,
} from "~/lib/validators/completion";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function showToast(title: string, description: string | null = null) {
  toast(title, {
    description: description ?? null,
    duration: 2500,
  });
}

export function showErrorToast(t: TranslationFunction, message?: MessageKey) {
  showToast(
    t("errors.unexpected.title"),
    message ? t(message) : t("errors.unexpected.message"),
  );
}

export function beautifyInstanceStatus(
  t: TranslationFunction,
  status: InstanceStatus,
) {
  return t(
    `common.statuses.${status.toLowerCase() as Lowercase<InstanceStatus>}`,
  );
}

export function beautifyFieldType(t: TranslationFunction, type: FieldType) {
  return t(`common.fieldTypes.${type.toLowerCase() as Lowercase<FieldType>}`);
}

export function beautifyRole(t: TranslationFunction, role: Role) {
  return t(`common.roles.${role.toLowerCase() as Lowercase<Role>}`);
}

export function beautifyTeamRole(t: TranslationFunction, role: TeamRole) {
  return t(`common.roles.${role.toLowerCase() as Lowercase<TeamRole>}`);
}

export function isProjectDone(projectTasks: Pick<ProjectTask, "status">[]) {
  return isProjectComplete({ ProjectTask: projectTasks });
}

/** Client mirror of the server-side completion rule (see `isInstanceComplete`). */
export function isTaskDone(instance: {
  InstanceField: { value: string }[];
  InstanceTask: { status: InstanceStatus }[];
}) {
  return isInstanceComplete(instance);
}
