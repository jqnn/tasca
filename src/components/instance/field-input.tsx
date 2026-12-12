"use client";

import { Label } from "~/components/ui/label";
import { Input } from "~/components/ui/input";
import * as React from "react";
import type { InstanceField, TemplateField } from "@prisma/client";
import { api } from "~/trpc/react";
import { cn, showErrorToast } from "~/lib/utils";
import { useTranslations } from "next-intl";
import debounce from "lodash.debounce";
import { IconAlertCircle, IconCheck, IconLoader2 } from "@tabler/icons-react";

type SaveState = "idle" | "pending" | "saved" | "error";

/** Shows whether an auto-saved value has reached the server. */
function SaveIndicator({ state }: { state: SaveState }) {
  const t = useTranslations("components.field");
  if (state === "idle") return null;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs",
        state === "error" ? "text-destructive" : "text-muted-foreground",
      )}
    >
      {state === "pending" && (
        <IconLoader2 className="size-3.5 animate-spin" aria-hidden="true" />
      )}
      {state === "saved" && (
        <IconCheck className="text-primary size-3.5" aria-hidden="true" />
      )}
      {state === "error" && (
        <IconAlertCircle className="size-3.5" aria-hidden="true" />
      )}
      {state === "pending" && t("saving")}
      {state === "saved" && t("saved")}
      {state === "error" && t("error")}
    </span>
  );
}

export default function FieldInput({
  instance,
  field,
  disabled,
}: {
  instance: InstanceField;
  field: TemplateField;
  disabled: boolean;
}) {
  const t = useTranslations();
  const [value, setValue] = React.useState<string>(instance.value);
  const [saveState, setSaveState] = React.useState<SaveState>("idle");

  const utils = api.useUtils();

  const updateMutation = api.instance.updateValue.useMutation({
    onError: () => {
      setSaveState("error");
      showErrorToast(t);
    },
    onSuccess: () => {
      setSaveState("saved");
      void utils.instance.find.invalidate({ id: instance.instanceId });
    },
  });

  const updateMutationRef = React.useRef(updateMutation);
  const instanceIdRef = React.useRef(instance.id);

  React.useEffect(() => {
    updateMutationRef.current = updateMutation;
    instanceIdRef.current = instance.id;
  }, [updateMutation, instance.id]);

  const debouncedUpdate = React.useMemo<
    ReturnType<typeof debounce<(value: string) => void>>
  >(() => {
    return debounce((newValue: string) => {
      updateMutationRef.current.mutate({
        id: instanceIdRef.current,
        value: newValue,
      });
    }, 350);
  }, []);

  React.useEffect(() => {
    return () => {
      debouncedUpdate.cancel();
    };
  }, [debouncedUpdate]);

  // Hide the "saved" confirmation again after a moment.
  React.useEffect(() => {
    if (saveState !== "saved") return;
    const timeout = setTimeout(() => setSaveState("idle"), 2000);
    return () => clearTimeout(timeout);
  }, [saveState]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = e.target.value;
    setValue(newValue);
    setSaveState("pending");
    debouncedUpdate(newValue);
  };

  const id = `field-${instance.id}`;
  const missing = !disabled && value.trim() === "";

  return (
    <div className="flex flex-col gap-2">
      <div className="flex min-h-5 items-center justify-between gap-2">
        <Label htmlFor={id} className="gap-1.5">
          {field.label}
          {missing && (
            <>
              <span
                aria-hidden="true"
                className="bg-signal size-1.5 rounded-full"
              />
              <span className="sr-only">{t("components.field.required")}</span>
            </>
          )}
        </Label>
        <span aria-live="polite">
          <SaveIndicator state={saveState} />
        </span>
      </div>
      <Input
        id={id}
        value={value}
        placeholder={field.placeHolder ?? undefined}
        type={field.fieldType.toLowerCase()}
        // completed processes stay readable (and copyable), just not editable
        readOnly={disabled}
        onChange={handleChange}
        aria-invalid={saveState === "error" ? true : undefined}
        className="read-only:bg-muted/50 h-10 read-only:shadow-none"
      />
    </div>
  );
}
