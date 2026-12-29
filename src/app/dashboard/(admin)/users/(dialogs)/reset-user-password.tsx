import * as React from "react";
import { useTranslations } from "next-intl";
import { api } from "~/trpc/react";
import { FormDialog } from "~/components/forms/form-dialog";
import { PasswordField } from "~/components/forms/password-field";
import { resetPasswordFormSchema } from "~/components/forms/schemas";
import { showToast } from "~/lib/utils";
import { PASSWORD_MAX } from "~/lib/validators/limits";

/** Lets an admin give a local user a new password. */
export default function ResetUserPasswordDialog({
  user,
  setOpen,
}: {
  user: { id: number; userName: string };
  setOpen: (open: boolean) => void;
}) {
  const t = useTranslations();
  const mutation = api.user.resetPassword.useMutation();

  return (
    <FormDialog
      open={true}
      setOpen={setOpen}
      title={t("user.resetPassword.title")}
      description={t("user.resetPassword.description", { user: user.userName })}
      submitLabel={t("user.resetPassword.submit")}
      schema={resetPasswordFormSchema}
      defaultValues={{ password: "" }}
      onSubmit={async ({ password }) => {
        await mutation.mutateAsync({ id: user.id, password });
        showToast(
          t("user.resetPassword.saved.title"),
          t("user.resetPassword.saved.message", { user: user.userName }),
        );
        setOpen(false);
      }}
    >
      {({ control }) => (
        <PasswordField
          control={control}
          name="password"
          label={t("user.password.new")}
          description={t("forms.user.passwordHint")}
          required
          maxLength={PASSWORD_MAX}
        />
      )}
    </FormDialog>
  );
}
