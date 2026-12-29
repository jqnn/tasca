/**
 * Rules for process fields and steps shared by server and client: choices of
 * SELECT fields, conditional steps, progress and field values. Pure
 * functions, no server imports.
 */

type FieldTypeName = "TEXT" | "NUMBER" | "DATE" | "SELECT";
type StepStatusName = "OPEN" | "COMPLETED" | "SKIPPED";

/** Reads a JSON array of strings (`options`, `conditionValues`); else `[]`. */
export function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

/** A completed or "not applicable" step no longer blocks the process. */
export function isStepSettled(status: StepStatusName) {
  return status === "COMPLETED" || status === "SKIPPED";
}

type ConditionalStep = {
  conditionFieldId: number | null;
  conditionValues: unknown;
};

type FieldValue = { id: number; value: string };

/**
 * Whether a step applies to the process: steps without a condition always
 * do, conditional ones only while their field holds one of the values.
 */
export function isStepVisible(
  step: ConditionalStep,
  fields: readonly FieldValue[] | ReadonlyMap<number, string>,
) {
  if (step.conditionFieldId === null) return true;
  const values = stringList(step.conditionValues);
  if (values.length === 0) return true;
  const value: string | undefined =
    fields instanceof Map
      ? (fields as ReadonlyMap<number, string>).get(step.conditionFieldId)
      : (fields as readonly FieldValue[]).find(
          (field) => field.id === step.conditionFieldId,
        )?.value;
  return value !== undefined && values.includes(value);
}

type ProcessParts<S extends ConditionalStep & { status: StepStatusName }> = {
  InstanceTask: readonly S[];
  InstanceField: readonly FieldValue[];
};

/** The steps that apply to the process (see {@link isStepVisible}). */
export function visibleSteps<
  S extends ConditionalStep & { status: StepStatusName },
>(process: ProcessParts<S>): S[] {
  const values = new Map(
    process.InstanceField.map((field) => [field.id, field.value]),
  );
  return process.InstanceTask.filter((step) => isStepVisible(step, values));
}

/** Settled and total steps that apply to the process. */
export function processProgress<
  S extends ConditionalStep & { status: StepStatusName },
>(process: ProcessParts<S>) {
  const steps = visibleSteps(process);
  return {
    total: steps.length,
    done: steps.filter((step) => isStepSettled(step.status)).length,
  };
}

/** What still keeps a process from being completed. */
export type CompletionGaps = {
  /** Steps that apply and are neither completed nor not applicable. */
  steps: number;
  /** Empty required fields. */
  fields: number;
  signature: boolean;
};

/**
 * What is missing before a process may be completed: every step that applies
 * has to be settled, every required field filled and, if the process needs a
 * signature, the signature given.
 */
export function completionGaps<
  S extends ConditionalStep & { status: StepStatusName },
>(
  process: {
    InstanceTask: readonly S[];
    InstanceField: readonly (FieldValue & { required: boolean })[];
  },
  signatureMissing: boolean,
): CompletionGaps {
  const { done, total } = processProgress(process);
  return {
    steps: total - done,
    fields: process.InstanceField.filter(
      (field) => field.required && field.value.trim() === "",
    ).length,
    signature: signatureMissing,
  };
}

/** Whether nothing keeps a process from being completed any more. */
export function isProcessComplete(gaps: CompletionGaps) {
  return gaps.steps === 0 && gaps.fields === 0 && !gaps.signature;
}

/** Calendar day `YYYY-MM-DD` with a real date. */
export function isIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

/**
 * Checks a value for a field of `type`; an empty value always passes (the
 * field is then still open). Returns an English reason or `null`.
 */
export function checkFieldValue(
  field: { fieldType: FieldTypeName; options: unknown },
  value: string,
): string | null {
  if (value === "") return null;
  switch (field.fieldType) {
    case "DATE":
      return isIsoDate(value) ? null : "Expected a date (YYYY-MM-DD)";
    case "SELECT":
      return stringList(field.options).includes(value)
        ? null
        : "Expected one of the field's options";
    case "NUMBER":
      return value.trim() === "" || Number.isFinite(Number(value))
        ? null
        : "Expected a number";
    default:
      return null;
  }
}

/**
 * The value a field of a new process starts with: the first of `candidates`
 * that is filled and (still) valid for the field, else empty.
 */
export function initialFieldValue(
  field: { fieldType: FieldTypeName; options: unknown },
  ...candidates: (string | null | undefined)[]
) {
  return (
    candidates.find(
      (value) =>
        value != null &&
        value.trim() !== "" &&
        checkFieldValue(field, value) === null,
    ) ?? ""
  );
}
