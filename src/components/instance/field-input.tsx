"use client";

import { Label } from "~/components/ui/label";
import { Input } from "~/components/ui/input";
import * as React from "react";
import type { InstanceField } from "@prisma/client";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { stringList } from "~/lib/process-fields";
import { api } from "~/trpc/react";
import { useRefreshProcess } from "~/components/instance/use-refresh-process";
import { cn, showErrorToast } from "~/lib/utils";
import { useTranslations } from "next-intl";
import debounce from "lodash.debounce";
import { IconAlertCircle, IconCheck, IconLoader2 } from "@tabler/icons-react";

type SaveState = "idle" | "pending" | "saved" | "error";

/** Shows whether an auto-saved value has reached the server. */
function SaveIndicator({
  state,
  onRetry,
}: {
  state: SaveState;
  onRetry: () => void;
}) {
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
      {state === "error" && (
        <>
          {t("error")}
          <button
            type="button"
            onClick={onRetry}
            className="focus-visible:ring-ring/50 cursor-pointer rounded-sm font-medium underline underline-offset-2 outline-none focus-visible:ring-[3px]"
          >
            {t("retry")}
          </button>
        </>
      )}
    </span>
  );
}

/** A field of a process, as copied from its template. */
export type ProcessField = Pick<
  InstanceField,
  | "id"
  | "instanceId"
  | "value"
  | "label"
  | "placeHolder"
  | "fieldType"
  | "options"
  | "required"
>;

/** Choice list of a SELECT field; `none` clears the value. */
const NONE = "__none__";

export default function FieldInput({
  field,
  disabled,
}: {
  field: ProcessField;
  disabled: boolean;
}) {
  const t = useTranslations();
  const [value, setValue] = React.useState<string>(field.value);
  const [saveState, setSaveState] = React.useState<SaveState>("idle");

  const refresh = useRefreshProcess();

  const updateMutation = api.instance.updateValue.useMutation({
    onError: (error) => {
      setSaveState("error");
      showErrorToast(t, error);
    },
    onSuccess: () => {
      setSaveState("saved");
      void refresh(field.instanceId);
    },
  });

  const updateMutationRef = React.useRef(updateMutation);
  const fieldIdRef = React.useRef(field.id);

  React.useEffect(() => {
    updateMutationRef.current = updateMutation;
    fieldIdRef.current = field.id;
  }, [updateMutation, field.id]);

  const debouncedUpdateRef = React.useRef<ReturnType<
    typeof debounce<(value: string) => void>
  > | null>(null);

  React.useEffect(() => {
    const debouncedUpdate = debounce((newValue: string) => {
      updateMutationRef.current.mutate({
        id: fieldIdRef.current,
        value: newValue,
      });
    }, 350);
    debouncedUpdateRef.current = debouncedUpdate;
    return () => {
      // leaving the page right after typing must not lose the value
      debouncedUpdate.flush();
    };
  }, []);

  // Hide the "saved" confirmation again after a moment.
  React.useEffect(() => {
    if (saveState !== "saved") return;
    const timeout = setTimeout(() => setSaveState("idle"), 2000);
    return () => clearTimeout(timeout);
  }, [saveState]);

  const change = (newValue: string, immediately = false) => {
    setValue(newValue);
    setSaveState("pending");
    debouncedUpdateRef.current?.(newValue);
    // choices and dates are picked, not typed: save right away
    if (immediately) debouncedUpdateRef.current?.flush();
  };

  const id = `field-${field.id}`;
  const missing = field.required && !disabled && value.trim() === "";
  const options = stringList(field.options);
  // a value chosen before the choices changed stays visible
  if (
    value !== "" &&
    field.fieldType === "SELECT" &&
    !options.includes(value)
  ) {
    options.unshift(value);
  }

  let control: React.ReactNode;
  if (field.fieldType === "SELECT") {
    control = disabled ? (
      <Input
        id={id}
        value={value}
        readOnly
        className="read-only:bg-muted/50 h-10 read-only:shadow-none"
      />
    ) : (
      <Select
        value={value === "" ? undefined : value}
        onValueChange={(next) => change(next === NONE ? "" : next, true)}
      >
        <SelectTrigger
          id={id}
          className="h-10 w-full data-[size=default]:h-10"
          aria-invalid={saveState === "error" ? true : undefined}
        >
          <SelectValue
            placeholder={field.placeHolder ?? t("components.field.choose")}
          />
        </SelectTrigger>
        <SelectContent>
          {value !== "" && (
            <SelectItem value={NONE}>
              <span className="text-muted-foreground">
                {t("components.field.clear", { label: field.label })}
              </span>
            </SelectItem>
          )}
          {options.map((option) => (
            <SelectItem key={option} value={option}>
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  } else {
    control = (
      <Input
        id={id}
        value={value}
        placeholder={field.placeHolder ?? undefined}
        type={
          field.fieldType === "DATE"
            ? "date"
            : field.fieldType === "NUMBER"
              ? "number"
              : "text"
        }
        // completed processes stay readable (and copyable), just not editable
        readOnly={disabled}
        onChange={(event) =>
          change(event.target.value, field.fieldType === "DATE")
        }
        aria-invalid={saveState === "error" ? true : undefined}
        className="read-only:bg-muted/50 h-10 read-only:shadow-none"
      />
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex min-h-5 items-center justify-between gap-2">
        <Label htmlFor={id} className="min-w-0 gap-1.5">
          <span className="min-w-0 wrap-anywhere">{field.label}</span>
          {!field.required && !disabled && (
            <span className="text-muted-foreground font-normal">
              {t("components.field.optional")}
            </span>
          )}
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
        <span aria-live="polite" className="flex">
          <SaveIndicator
            state={saveState}
            onRetry={() => change(value, true)}
          />
        </span>
      </div>
      {control}
    </div>
  );
}
