"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { z } from "zod";
import { api } from "~/trpc/react";
import { FormDialog, FormSubmitError } from "~/components/forms/form-dialog";
import { PasswordField } from "~/components/forms/password-field";
import { passwordSchema } from "~/components/forms/schemas";
import { isPasswordLockedError, isWrongPasswordError } from "~/lib/user-errors";
import { showToast } from "~/lib/utils";
import { PASSWORD_MAX } from "~/lib/validators/limits";

/** Lets the signed-in user of a local account choose a new password. */
export function ChangePasswordDialog({
  userName,
  open,
  setOpen,
}: {
  userName: string;
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  const t = useTranslations();
  const mutation = api.user.changePassword.useMutation();

  const schema = React.useMemo(
    () =>
      z
        .object({
          currentPassword: z.string().min(1).max(PASSWORD_MAX),
          newPassword: passwordSchema,
          passwordConfirm: z.string(),
        })
        .refine((value) => value.newPassword === value.passwordConfirm, {
          path: ["passwordConfirm"],
          message: t("setup.admin.passwordMismatch"),
        }),
    [t],
  );

  return (
    <FormDialog
      open={open}
      setOpen={setOpen}
      title={t("user.password.title")}
      description={t("user.password.description")}
      submitLabel={t("user.password.submit")}
      schema={schema}
      defaultValues={{
        currentPassword: "",
        newPassword: "",
        passwordConfirm: "",
      }}
      onSubmit={async ({ currentPassword, newPassword }, form) => {
        try {
          await mutation.mutateAsync({ currentPassword, newPassword });
        } catch (error) {
          if (isPasswordLockedError(error)) {
            throw new FormSubmitError(t("user.password.locked"));
          }
          if (!isWrongPasswordError(error)) throw error;
          form.setError("currentPassword", {
            message: t("user.password.wrong"),
          });
          return;
        }
        showToast(
          t("user.password.saved.title"),
          t("user.password.saved.message"),
        );
        setOpen(false);
      }}
    >
      {({ control }) => (
        <>
          {/* tells password managers which entry to update */}
          <input
            type="text"
            autoComplete="username"
            value={userName}
            readOnly
            hidden
          />
          <PasswordField
            control={control}
            name="currentPassword"
            label={t("user.password.current")}
            autoComplete="current-password"
            required
            maxLength={PASSWORD_MAX}
          />
          <PasswordField
            control={control}
            name="newPassword"
            label={t("user.password.new")}
            description={t("forms.user.passwordHint")}
            required
            maxLength={PASSWORD_MAX}
          />
          <PasswordField
            control={control}
            name="passwordConfirm"
            label={t("setup.admin.passwordConfirm")}
            required
            maxLength={PASSWORD_MAX}
          />
        </>
      )}
    </FormDialog>
  );
}
