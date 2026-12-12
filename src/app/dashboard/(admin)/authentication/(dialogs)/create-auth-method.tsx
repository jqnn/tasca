import * as React from "react";
import { useTranslations } from "next-intl";
import { type AuthMethod, AuthMethodType, SecurityType } from "@prisma/client";
import { api } from "~/trpc/react";
import { completeCreate, FormDialog } from "~/components/forms/form-dialog";
import { TextField } from "~/components/forms/text-field";
import { PasswordField } from "~/components/forms/password-field";
import { NumberField } from "~/components/forms/number-field";
import { SelectField } from "~/components/forms/select-field";
import {
  creatableAuthMethodTypes,
  createAuthMethodFormSchema,
} from "~/components/forms/schemas";

export default function CreateAuthenticationMethodDialog({
  open,
  setOpen,
  onCreate,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  onCreate?: (authMethod: Omit<AuthMethod, "password">) => void | null;
}) {
  const t = useTranslations();
  const existsMutation = api.authMethod.exists.useMutation();
  const createMutation = api.authMethod.create.useMutation();

  return (
    <FormDialog
      open={open}
      setOpen={setOpen}
      title={t("forms.authMethod.title")}
      description={t("forms.authMethod.description")}
      submitLabel={t("common.create")}
      schema={createAuthMethodFormSchema}
      defaultValues={{
        type: AuthMethodType.AD,
        description: "",
        controllers: "",
        baseDN: "",
        accountSuffix: "",
        usersDN: "",
        uidAttribute: "",
        securityType: SecurityType.TLS,
        userName: "",
        password: "",
      }}
      onSubmit={async (values, form) => {
        const exists = await existsMutation.mutateAsync({
          description: values.description,
        });
        if (exists) {
          form.setError("description", {
            message: t("forms.authMethod.exists"),
          });
          return;
        }

        const authMethod = await createMutation.mutateAsync(values);
        completeCreate(authMethod, setOpen, onCreate);
      }}
    >
      {({ control, watch }) => {
        const type = watch("type");
        return (
          <>
            <SelectField
              control={control}
              name="type"
              label={t("forms.authMethod.type")}
              placeholder={t("forms.authMethod.typePlaceholder")}
              required
              options={creatableAuthMethodTypes.map((value) => ({
                value,
                label: value,
              }))}
            />
            <TextField
              control={control}
              name="description"
              label={t("forms.authMethod.name")}
              required
              maxLength={1000}
            />
            <TextField
              control={control}
              name="controllers"
              label={t("forms.authMethod.controller")}
              required
              maxLength={1000}
            />
            <TextField
              control={control}
              name="baseDN"
              label={t("forms.authMethod.baseDN")}
              placeholder={"CN=Users,CN=Firma,DC=domain,DC=local"}
              required
              maxLength={1000}
            />

            {type === AuthMethodType.AD && (
              <TextField
                control={control}
                name="accountSuffix"
                label={t("forms.authMethod.suffix")}
                placeholder={"@domain.local"}
                required
                maxLength={1000}
              />
            )}

            {type === AuthMethodType.LDAP && (
              <>
                <TextField
                  control={control}
                  name="usersDN"
                  label={t("forms.authMethod.userDN")}
                  required
                  maxLength={1000}
                />
                <TextField
                  control={control}
                  name="uidAttribute"
                  label={t("forms.authMethod.uidAttribute")}
                  placeholder={"uid"}
                  required
                />
              </>
            )}

            <SelectField
              control={control}
              name="securityType"
              label={t("forms.authMethod.securityType")}
              placeholder={t("forms.authMethod.securityTypePlaceholder")}
              required
              options={Object.values(SecurityType).map((value) => ({
                value,
                label: value,
              }))}
            />
            <NumberField
              control={control}
              name="port"
              label={t("forms.authMethod.port")}
              placeholder={"389"}
              required
              min={1}
              max={65535}
            />
            <TextField
              control={control}
              name="userName"
              label={t("forms.authMethod.userName")}
              placeholder={t("forms.authMethod.userNamePlaceholder")}
              required
              autoComplete="off"
              maxLength={256}
            />
            <PasswordField
              control={control}
              name="password"
              label={t("forms.authMethod.password")}
              placeholder={t("forms.authMethod.passwordPlaceholder")}
              required
              maxLength={256}
            />
          </>
        );
      }}
    </FormDialog>
  );
}
