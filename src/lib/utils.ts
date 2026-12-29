import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { toast } from "sonner";
import type {
  FieldType,
  ProcessStatus,
  ProjectTask,
  Role,
  TeamRole,
} from "@prisma/client";
import type { MessageKey, Translator as TranslationFunction } from "~/lib/i18n";
import { describeError } from "~/lib/errors";
import { isRateLimitedError, wasRecentlyRateLimited } from "~/lib/rate-limit";
import { isProjectComplete } from "~/lib/validators/completion";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Up to two initials of a name. Spaces and hyphens separate words:
 * "Lena Krause" -> "LK", "Demo-Benutzer" -> "DB", "admin" -> "AD".
 */
export function initialsOf(name: string) {
  const parts = name
    .trim()
    .split(/[\s-]+/)
    .filter(Boolean);
  const letters =
    parts.length > 1
      ? `${parts[0]![0]}${parts[parts.length - 1]![0]}`
      : name.trim().slice(0, 2);
  return letters.toUpperCase();
}

/**
 * `useNow` only ticks every minute, so a timestamp written just now can be
 * slightly ahead of it; clamp it so it never reads "in 17 seconds".
 */
export function pastOrNow(time: Date | string, now: Date) {
  return new Date(Math.min(new Date(time).getTime(), now.getTime()));
}

export function showToast(title: string, description: string | null = null) {
  toast(title, {
    description: description ?? null,
    duration: 2500,
  });
}

/**
 * Tells the user why an action failed, whose fault it is and, for unexpected
 * errors, offers the id under which the server logged it. `message` replaces
 * the general explanation where the caller knows better.
 */
export function showErrorToast(
  t: TranslationFunction,
  error: unknown,
  message?: MessageKey,
) {
  // the rate limit shows its own toast (see `TRPCReactProvider`)
  if (isRateLimitedError(error) || wasRecentlyRateLimited()) return;
  const { cause, id } = describeError(error);
  toast.error(t("errors.action.title"), {
    description: t(message ?? `errors.cause.${cause}`),
    // there is something to read and maybe to copy
    duration: 8000,
    action: id
      ? {
          label: t("errors.copyId"),
          onClick: () => void navigator.clipboard?.writeText(id),
        }
      : undefined,
  });
}

/** Also for projects and their tasks, which are open or completed. */
export function beautifyProcessStatus(
  t: TranslationFunction,
  status: ProcessStatus,
) {
  return t(
    `common.statuses.${status.toLowerCase() as Lowercase<ProcessStatus>}`,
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
