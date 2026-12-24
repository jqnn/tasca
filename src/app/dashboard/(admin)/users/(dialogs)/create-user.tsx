import * as React from "react";
import { useTranslations } from "next-intl";
import { AuthMethodType, Role, type User } from "@prisma/client";
import { api } from "~/trpc/react";
import { beautifyRole } from "~/lib/utils";
import { completeCreate, FormDialog } from "~/components/forms/form-dialog";
import { TextField } from "~/components/forms/text-field";
import { PasswordField } from "~/components/forms/password-field";
import { SelectField } from "~/components/forms/select-field";
import { createUserFormSchema } from "~/components/forms/schemas";
import { EMAIL_MAX } from "~/lib/validators/limits";
import { isEmailTakenError } from "~/lib/user-errors";

export default function CreateUserDialog({
  open,
  setOpen,
  onCreate,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  onCreate?: (user: Omit<User, "password">) => void | null;
}) {
  const t = useTranslations();
  const existsMutation = api.user.exists.useMutation();
  const createMutation = api.user.create.useMutation();
  const authMethodsQuery = api.authMethod.findAll.useQuery();
  const authMethods = authMethodsQuery.data;
  const { data: settings } = api.settings.get.useQuery();

  const isLocalMethod = React.useCallback(
    (id: number) =>
      authMethods?.find((method) => method.id === id)?.type ===
      AuthMethodType.LOCAL,
    [authMethods],
  );
  const schema = React.useMemo(
    () => createUserFormSchema(isLocalMethod),
    [isLocalMethod],
  );

  return (
    <FormDialog
      open={open}
      setOpen={setOpen}
      title={t("forms.user.title")}
      description={t("forms.user.description")}
      submitLabel={t("common.create")}
      schema={schema}
      defaultValues={{
        userName: "",
        displayName: "",
        role: settings?.defaultRole ?? Role.USER,
        authMethod: "",
        password: "",
        email: "",
      }}
      submitDisabled={!authMethods}
      onSubmit={async (values, form) => {
        const exists = await existsMutation.mutateAsync({
          userName: values.userName,
        });
        if (exists) {
          form.setError("userName", { message: t("forms.user.exists") });
          return;
        }

        let user;
        try {
          user = await createMutation.mutateAsync(values);
        } catch (error) {
          if (!isEmailTakenError(error)) throw error;
          form.setError("email", { message: t("forms.user.emailTaken") });
          return;
        }
        if (!user) throw new Error("User could not be created");
        completeCreate(user, setOpen, onCreate);
      }}
    >
      {({ control, watch }) => (
        <>
          <TextField
            control={control}
            name="userName"
            label={t("forms.user.userName")}
            description={t("forms.user.userNameHint")}
            required
            autoComplete="off"
            maxLength={64}
          />
          <TextField
            control={control}
            name="displayName"
            label={t("forms.user.displayName")}
            required
            autoComplete="off"
            maxLength={100}
          />
          <SelectField
            control={control}
            name="role"
            label={t("forms.user.role")}
            placeholder={t("forms.user.rolePlaceholder")}
            required
            options={Object.values(Role).map((role) => ({
              value: role,
              label: beautifyRole(t, role),
            }))}
          />
          <SelectField
            control={control}
            name="authMethod"
            label={t("forms.user.authMethod")}
            placeholder={t("forms.user.authMethodPlaceholder")}
            required
            query={authMethodsQuery}
            options={(authMethods ?? []).map((method) => ({
              value: method.id.toString(),
              label: method.description,
            }))}
          />
          {isLocalMethod(Number(watch("authMethod"))) && (
            <>
              <PasswordField
                control={control}
                name="password"
                label={t("forms.user.password")}
                description={t("forms.user.passwordHint")}
                required
                maxLength={256}
              />
              <TextField
                control={control}
                name="email"
                type="email"
                label={t("forms.user.email")}
                description={t("forms.user.emailHint")}
                autoComplete="off"
                maxLength={EMAIL_MAX}
              />
            </>
          )}
        </>
      )}
    </FormDialog>
  );
}
