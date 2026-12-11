import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { sha256 } from "js-sha256";
import { toast } from "sonner";
import type {
  InstanceStatus,
  ProjectTask,
  Role,
  TeamRole,
} from "@prisma/client";
import type { TranslationFunction } from "~/types/translation-types";
import {
  isInstanceComplete,
  isProjectComplete,
} from "~/lib/validators/completion";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function hashPassword(password: string) {
  return sha256(password);
}

export function escapeLDAPSearchFilter(value: string): string {
  return value
    .replace(/\\/g, "\\5c")
    .replace(/\*/g, "\\2a")
    .replace(/\(/g, "\\28")
    .replace(/\)/g, "\\29")
    .replace(/\0/g, "\\00");
}

export function showToast(title: string, description: string | null = null) {
  toast(title, {
    description: description ?? null,
    duration: 2500,
  });
}

export function showErrorToast(t: TranslationFunction, message?: string) {
  showToast(
    t("errors.unexpected.title"),
    message ? t("errors.unexpected.message") : t("errors.unexpected.message"),
  );
}

export function beautifyInstanceStatus(
  t: TranslationFunction,
  status: InstanceStatus,
) {
  return t(`common.statuses.${status.trim().toLowerCase()}`);
}

export function beautifyRole(t: TranslationFunction, role: Role) {
  return t(`common.roles.${role.trim().toLowerCase()}`);
}

export function beautifyTeamRole(t: TranslationFunction, role: TeamRole) {
  return t(`common.roles.${role.trim().toLowerCase()}`);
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
