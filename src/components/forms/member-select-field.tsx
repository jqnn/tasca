"use client";

import * as React from "react";
import type { FieldPath, FieldValues } from "react-hook-form";
import { useTranslations } from "next-intl";
import { api } from "~/trpc/react";
import type { BaseFieldProps } from "~/components/forms/field-row";
import { SelectField } from "~/components/forms/select-field";
import { personName } from "~/components/instance/process-people";

/** Picks a member of a team, or nobody (`"none"`). */
export function MemberSelectField<
  TInput extends FieldValues,
  TOutput,
  TName extends FieldPath<TInput>,
>({
  teamId,
  current,
  ...props
}: BaseFieldProps<TInput, TOutput, TName> & {
  teamId: number;
  /** The person chosen so far, shown even if they have left the team. */
  current?: { id: number; userName: string; displayName: string | null } | null;
}) {
  const t = useTranslations("team.process");
  const members = api.teamMember.findAll.useQuery({ id: teamId });

  const options = [
    { value: "none", label: t("unassigned") },
    ...(members.data ?? []).map((member) => ({
      value: String(member.userId),
      label: personName(member.user),
    })),
  ];
  if (
    current &&
    !options.some((option) => option.value === String(current.id))
  ) {
    options.push({ value: String(current.id), label: personName(current) });
  }

  return <SelectField {...props} query={members} options={options} />;
}
