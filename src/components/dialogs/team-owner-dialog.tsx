"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { FormDialog } from "~/components/forms/form-dialog";
import {
  SelectField,
  type SelectFieldProps,
} from "~/components/forms/select-field";
import { teamOwnerFormSchema } from "~/components/forms/schemas";
import { personName } from "~/components/instance/process-people";
import { showToast } from "~/lib/utils";

type OwnerForm = { userId: string };

/** Picks the new owner of a team among its other active members. */
export function TeamOwnerDialog({
  title,
  description,
  submitLabel,
  team,
  candidates,
  query,
  onSubmit,
  setOpen,
}: {
  title: string;
  description: string;
  submitLabel: string;
  /** Name of the team. */
  team: string;
  /** Everyone who can become the owner. */
  candidates: { id: number; userName: string; displayName: string | null }[];
  /** The query that loads `candidates`. */
  query: NonNullable<
    SelectFieldProps<OwnerForm, { userId: number }, "userId">["query"]
  >;
  onSubmit: (userId: number) => Promise<unknown>;
  setOpen: (open: boolean) => void;
}) {
  const t = useTranslations();
  const nobody = query.data !== undefined && candidates.length === 0;

  return (
    <FormDialog
      open={true}
      setOpen={setOpen}
      title={title}
      description={description}
      submitLabel={submitLabel}
      schema={teamOwnerFormSchema}
      defaultValues={{ userId: "" }}
      submitDisabled={candidates.length === 0}
      onSubmit={async ({ userId }) => {
        await onSubmit(userId);
        const owner = candidates.find((candidate) => candidate.id === userId);
        showToast(
          t("team.owner.changed.title"),
          t("team.owner.changed.message", {
            name: owner ? personName(owner) : t("common.unknown"),
            team,
          }),
        );
        setOpen(false);
      }}
    >
      {({ control }) => (
        <SelectField
          control={control}
          name="userId"
          label={t("team.owner.new")}
          description={t(
            nobody ? "team.owner.nobody" : "team.owner.candidatesHint",
          )}
          required
          query={query}
          options={candidates.map((candidate) => ({
            value: String(candidate.id),
            label: personName(candidate),
          }))}
        />
      )}
    </FormDialog>
  );
}
