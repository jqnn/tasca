import * as React from "react";
import { useTranslations } from "next-intl";
import { api } from "~/trpc/react";
import { FormDialog } from "~/components/forms/form-dialog";
import { TextField } from "~/components/forms/text-field";
import { userEmailFormSchema } from "~/components/forms/schemas";
import { EMAIL_MAX } from "~/lib/validators/limits";
import { isEmailTakenError } from "~/lib/user-errors";
import { showToast } from "~/lib/utils";

/** Lets an admin set or remove the email address of a local user. */
export default function EditUserEmailDialog({
  user,
  setOpen,
  onSaved,
}: {
  user: { id: number; userName: string; email: string | null };
  setOpen: (open: boolean) => void;
  onSaved: (email: string | null) => void;
}) {
  const t = useTranslations();
  const mutation = api.user.updateEmail.useMutation();

  return (
    <FormDialog
      open={true}
      setOpen={setOpen}
      title={t("forms.userEmail.title")}
      description={t("forms.userEmail.description", { user: user.userName })}
      submitLabel={t("forms.userEmail.submit")}
      schema={userEmailFormSchema}
      defaultValues={{ email: user.email ?? "" }}
      onSubmit={async (values, form) => {
        try {
          const result = await mutation.mutateAsync({
            id: user.id,
            email: values.email,
          });
          onSaved(result.email);
        } catch (error) {
          if (!isEmailTakenError(error)) throw error;
          form.setError("email", { message: t("forms.user.emailTaken") });
          return;
        }
        showToast(t("user.emailUpdated.title"), t("user.emailUpdated.message"));
        setOpen(false);
      }}
    >
      {({ control }) => (
        <TextField
          control={control}
          name="email"
          type="email"
          label={t("forms.userEmail.email")}
          autoComplete="off"
          maxLength={EMAIL_MAX}
        />
      )}
    </FormDialog>
  );
}
