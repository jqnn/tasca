import { describe, expect, it } from "vitest";
import {
  checkFieldValue,
  completionGaps,
  initialFieldValue,
  isProcessComplete,
  isStepVisible,
  processProgress,
  stringList,
} from "~/lib/process-fields";

const step = (
  status: "OPEN" | "COMPLETED" | "SKIPPED",
  condition?: { fieldId: number; values: string[] },
) => ({
  status,
  conditionFieldId: condition?.fieldId ?? null,
  conditionValues: condition?.values ?? null,
});

describe("stringList", () => {
  it("keeps only strings of an array", () => {
    expect(stringList(["a", 1, "b", null])).toEqual(["a", "b"]);
    expect(stringList(null)).toEqual([]);
    expect(stringList("a")).toEqual([]);
  });
});

describe("isStepVisible", () => {
  const fields = [{ id: 5, value: "Windows" }];

  it("shows steps without a condition", () => {
    expect(isStepVisible(step("OPEN"), fields)).toBe(true);
  });

  it("shows conditional steps only for a matching value", () => {
    expect(
      isStepVisible(step("OPEN", { fieldId: 5, values: ["Windows"] }), fields),
    ).toBe(true);
    expect(
      isStepVisible(step("OPEN", { fieldId: 5, values: ["macOS"] }), fields),
    ).toBe(false);
  });

  it("hides conditional steps while the field is empty or gone", () => {
    expect(
      isStepVisible(step("OPEN", { fieldId: 9, values: ["Windows"] }), fields),
    ).toBe(false);
    expect(
      isStepVisible(step("OPEN", { fieldId: 5, values: ["Windows"] }), [
        { id: 5, value: "" },
      ]),
    ).toBe(false);
  });

  it("treats a condition without values as none", () => {
    expect(isStepVisible(step("OPEN", { fieldId: 5, values: [] }), [])).toBe(
      true,
    );
  });
});

describe("processProgress and completionGaps", () => {
  const field = (id: number, value: string, required = true) => ({
    id,
    value,
    required,
  });
  const process = {
    InstanceField: [field(5, "macOS")],
    InstanceTask: [
      step("COMPLETED"),
      step("SKIPPED"),
      // does not apply: does not count and does not block
      step("OPEN", { fieldId: 5, values: ["Windows"] }),
    ],
  };

  it("counts only steps that apply, skipped ones as settled", () => {
    expect(processProgress(process)).toEqual({ done: 2, total: 2 });
    expect(completionGaps(process, false)).toEqual({
      steps: 0,
      fields: 0,
      signature: false,
    });
  });

  it("counts open steps that apply and empty required fields", () => {
    expect(
      completionGaps(
        { ...process, InstanceField: [field(5, "Windows")] },
        false,
      ),
    ).toEqual({ steps: 1, fields: 0, signature: false });
    expect(
      completionGaps(
        {
          ...process,
          InstanceField: [field(5, " "), field(6, ""), field(7, "", false)],
        },
        true,
      ),
    ).toEqual({ steps: 0, fields: 2, signature: true });
  });

  it("is complete only without any gap", () => {
    const none = { steps: 0, fields: 0, signature: false };
    expect(isProcessComplete(none)).toBe(true);
    expect(isProcessComplete({ ...none, steps: 1 })).toBe(false);
    expect(isProcessComplete({ ...none, fields: 1 })).toBe(false);
    expect(isProcessComplete({ ...none, signature: true })).toBe(false);
  });
});

describe("initialFieldValue", () => {
  const select = { fieldType: "SELECT" as const, options: ["A", "B"] };

  it("takes the first value the field accepts", () => {
    expect(initialFieldValue(select, "B", "A")).toBe("B");
    // no choice (any more), empty or not given
    expect(initialFieldValue(select, "C", "A")).toBe("A");
    expect(initialFieldValue(select, " ", null, undefined, "A")).toBe("A");
  });

  it("starts empty without one", () => {
    expect(initialFieldValue(select)).toBe("");
    expect(initialFieldValue(select, "C", null)).toBe("");
  });
});

describe("checkFieldValue", () => {
  const select = { fieldType: "SELECT" as const, options: ["A", "B"] };

  it("accepts empty values for every type", () => {
    expect(checkFieldValue(select, "")).toBeNull();
    expect(
      checkFieldValue({ fieldType: "DATE", options: null }, ""),
    ).toBeNull();
  });

  it("checks dates", () => {
    const date = { fieldType: "DATE" as const, options: null };
    expect(checkFieldValue(date, "2026-02-28")).toBeNull();
    expect(checkFieldValue(date, "2026-02-30")).not.toBeNull();
    expect(checkFieldValue(date, "28.02.2026")).not.toBeNull();
  });

  it("checks choices", () => {
    expect(checkFieldValue(select, "B")).toBeNull();
    expect(checkFieldValue(select, "C")).not.toBeNull();
  });

  it("checks numbers", () => {
    const number = { fieldType: "NUMBER" as const, options: null };
    expect(checkFieldValue(number, "12.5")).toBeNull();
    expect(checkFieldValue(number, "abc")).not.toBeNull();
  });

  it("accepts any text", () => {
    expect(
      checkFieldValue({ fieldType: "TEXT", options: null }, "anything"),
    ).toBeNull();
  });
});
