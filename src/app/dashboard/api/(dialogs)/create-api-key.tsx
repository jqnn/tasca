"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { TRPCClientError } from "@trpc/client";
import { api, type RouterOutputs } from "~/trpc/react";
import {
  completeCreate,
  FormDialog,
  FormSubmitError,
} from "~/components/forms/form-dialog";
import { TextField } from "~/components/forms/text-field";
import { SelectField } from "~/components/forms/select-field";
import {
  API_KEY_EXPIRY_CHOICES,
  createApiKeyFormSchema,
} from "~/components/forms/schemas";
import { API_KEY_NAME_MAX, API_KEYS_PER_USER_MAX } from "~/lib/validators";

export type CreatedApiKey = RouterOutputs["apiKeys"]["create"];

export default function CreateApiKeyDialog({
  open,
  setOpen,
  onCreate,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  onCreate: (apiKey: CreatedApiKey) => void;
}) {
  const t = useTranslations();
  const createMutation = api.apiKeys.create.useMutation();

  return (
    <FormDialog
      open={open}
      setOpen={setOpen}
      title={t("api.create.title")}
      description={t("api.create.description")}
      submitLabel={t("common.create")}
      schema={createApiKeyFormSchema}
      defaultValues={{ name: "", expiry: "90" }}
      onSubmit={async (values) => {
        try {
          const created = await createMutation.mutateAsync({
            name: values.name,
            expiresInDays: values.expiry,
          });
          completeCreate(created, setOpen, onCreate);
        } catch (error) {
          if (
            error instanceof TRPCClientError &&
            (error.data as { code?: string } | undefined)?.code ===
              "PRECONDITION_FAILED"
          ) {
            throw new FormSubmitError(
              t("api.keys.limit", { max: API_KEYS_PER_USER_MAX }),
            );
          }
          throw error;
        }
      }}
    >
      {({ control }) => (
        <>
          <TextField
            control={control}
            name="name"
            label={t("api.create.name")}
            placeholder={t("api.create.namePlaceholder")}
            required
            autoComplete="off"
            maxLength={API_KEY_NAME_MAX}
          />
          <SelectField
            control={control}
            name="expiry"
            label={t("api.create.expiry")}
            required
            options={API_KEY_EXPIRY_CHOICES.map((value) => ({
              value,
              label: t(`api.create.expiryOptions.${value}`),
            }))}
          />
        </>
      )}
    </FormDialog>
  );
}
