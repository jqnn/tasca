"use client";

import * as React from "react";
import type { Control } from "react-hook-form";
import { useTranslations } from "next-intl";
import { TextField } from "~/components/forms/text-field";
import { TextareaField } from "~/components/forms/textarea-field";
import { SelectField } from "~/components/forms/select-field";
import { DateField } from "~/components/forms/date-field";
import type {
  ProjectTaskFormInput,
  projectTaskFormSchema,
} from "~/components/forms/schemas";
import { TASK_DESCRIPTION_MAX, TASK_MAX } from "~/lib/validators/limits";
import type { z } from "zod";
import {
  nameOf,
  type Members,
  type ProjectStatusRow,
} from "~/app/dashboard/teams/[id]/(users)/projects/[pid]/types";

type Output = z.output<typeof projectTaskFormSchema>;

/** Fields of a project task, shared by the create dialog and the task panel. */
export function ProjectTaskFields({
  control,
  statuses,
  members,
  disabled = false,
}: {
  control: Control<ProjectTaskFormInput, unknown, Output>;
  statuses: ProjectStatusRow[];
  members: Members | undefined;
  disabled?: boolean;
}) {
  const t = useTranslations();

  return (
    <>
      <TextField
        control={control}
        name="task"
        label={t("forms.projectTask.task")}
        required
        maxLength={TASK_MAX}
        disabled={disabled}
      />
      <TextareaField
        control={control}
        name="description"
        label={t("common.description")}
        placeholder={t("forms.projectTask.descriptionPlaceholder")}
        maxLength={TASK_DESCRIPTION_MAX}
        className="max-h-[50vh] min-h-28"
        disabled={disabled}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          control={control}
          name="statusId"
          label={t("forms.projectTask.status")}
          required
          disabled={disabled}
          options={statuses.map((status) => ({
            value: String(status.id),
            label: status.name,
          }))}
        />
        <DateField
          control={control}
          name="dueDate"
          label={t("forms.projectTask.dueDate")}
          disabled={disabled}
        />
      </div>
      <SelectField
        control={control}
        name="editorId"
        label={t("team.common.editor")}
        disabled={disabled}
        loading={!members}
        options={[
          { value: "none", label: t("team.project.unassigned") },
          ...(members ?? []).map((member) => ({
            value: String(member.userId),
            label: nameOf(member.user),
          })),
        ]}
      />
    </>
  );
}
