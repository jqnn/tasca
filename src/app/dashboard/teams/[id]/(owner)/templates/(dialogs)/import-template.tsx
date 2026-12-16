"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { api } from "~/trpc/react";
import { useTeam } from "~/context/TeamProvider";
import { FormDialog, FormSubmitError } from "~/components/forms/form-dialog";
import { TextField } from "~/components/forms/text-field";
import { importTemplateFormSchema } from "~/components/forms/schemas";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { templateExport, type TemplateExport } from "~/lib/validators";
import { NAME_MAX } from "~/lib/validators/limits";

/** Largest template file the dialog reads. */
const FILE_MAX = 1024 * 1024;

type ParsedFile =
  | { status: "none" }
  | { status: "invalid"; message: string }
  | { status: "valid"; data: TemplateExport };

/** Creates a template from a file exported by tasca (see `templateExport`). */
export default function ImportTemplateDialog({
  open,
  setOpen,
  onImported,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  onImported?: (template: { id: number }) => void;
}) {
  const t = useTranslations();
  const { team } = useTeam();
  const fileId = React.useId();
  const fileHintId = React.useId();
  const [file, setFile] = React.useState<ParsedFile>({ status: "none" });
  const mutation = api.template.import.useMutation();

  const readFile = async (
    selected: File | undefined,
    setName: (name: string) => void,
  ) => {
    if (!selected) {
      setFile({ status: "none" });
      return;
    }
    if (selected.size > FILE_MAX) {
      setFile({
        status: "invalid",
        message: t("forms.importTemplate.tooLarge"),
      });
      return;
    }
    let json: unknown;
    try {
      json = JSON.parse(await selected.text());
    } catch {
      setFile({ status: "invalid", message: t("forms.importTemplate.noJson") });
      return;
    }
    const result = templateExport.safeParse(json);
    if (!result.success) {
      setFile({
        status: "invalid",
        message: t("forms.importTemplate.invalid"),
      });
      return;
    }
    setFile({ status: "valid", data: result.data });
    setName(result.data.template.name);
  };

  return (
    <FormDialog
      open={open}
      setOpen={(next) => {
        if (!next) setFile({ status: "none" });
        setOpen(next);
      }}
      title={t("forms.importTemplate.title")}
      description={t("forms.importTemplate.description")}
      submitLabel={t("forms.importTemplate.submit")}
      schema={importTemplateFormSchema}
      defaultValues={{ name: "" }}
      submitDisabled={file.status !== "valid"}
      onSubmit={async (values) => {
        if (file.status !== "valid") {
          throw new FormSubmitError(t("forms.importTemplate.pickFile"));
        }
        const template = await mutation.mutateAsync({
          teamId: team.id,
          data: {
            ...file.data,
            template: { ...file.data.template, name: values.name },
          },
        });
        setFile({ status: "none" });
        setOpen(false);
        onImported?.(template);
      }}
    >
      {(form) => (
        <>
          <div className="grid gap-1.5">
            <Label htmlFor={fileId}>
              {t("forms.importTemplate.file")}
              <span aria-hidden="true" className="text-destructive">
                *
              </span>
            </Label>
            <Input
              id={fileId}
              type="file"
              accept="application/json,.json"
              required
              aria-describedby={fileHintId}
              aria-invalid={file.status === "invalid"}
              onChange={(event) =>
                void readFile(event.target.files?.[0], (name) =>
                  form.setValue("name", name.slice(0, NAME_MAX), {
                    shouldValidate: true,
                  }),
                )
              }
            />
            <p
              id={fileHintId}
              role={file.status === "invalid" ? "alert" : undefined}
              className={
                file.status === "invalid"
                  ? "text-destructive text-xs"
                  : "text-muted-foreground text-xs"
              }
            >
              {file.status === "invalid"
                ? file.message
                : file.status === "valid"
                  ? t("forms.importTemplate.summary", {
                      fields: file.data.template.fields.length,
                      steps: file.data.template.steps.length,
                    })
                  : t("forms.importTemplate.fileHint")}
            </p>
          </div>
          <TextField
            control={form.control}
            name="name"
            label={t("common.name")}
            required
            maxLength={NAME_MAX}
            disabled={file.status !== "valid"}
          />
        </>
      )}
    </FormDialog>
  );
}
