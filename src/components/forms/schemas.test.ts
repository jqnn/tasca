import { describe, expect, it } from "vitest";
import {
  createTemplateFieldFormSchema,
  createTemplateTaskFormSchema,
  processScheduleFormSchema,
  type ProcessScheduleFormInput,
  type TemplateFieldFormInput,
  type TemplateTaskFormInput,
} from "~/components/forms/schemas";
import {
  createTemplateFieldInput,
  createTemplateTaskInput,
  createProcessScheduleInput,
} from "~/lib/validators";
import { STEP_DESCRIPTION_MAX } from "~/lib/validators/limits";

describe("createTemplateFieldFormSchema", () => {
  const field = (
    values: Partial<TemplateFieldFormInput>,
  ): TemplateFieldFormInput => ({
    label: "Gerät",
    placeHolder: "",
    fieldType: "TEXT",
    options: "",
    required: true,
    defaultValue: "",
    ...values,
  });

  it("turns an empty default value into none", () => {
    expect(createTemplateFieldFormSchema.parse(field({}))).toMatchObject({
      required: true,
      defaultValue: null,
      options: null,
    });
    expect(
      createTemplateFieldFormSchema.parse(field({ defaultValue: "  " }))
        .defaultValue,
    ).toBeNull();
  });

  it("keeps a default the server accepts", () => {
    for (const values of [
      field({ defaultValue: "srv01", required: false }),
      field({ fieldType: "NUMBER", defaultValue: "4.5" }),
      field({ fieldType: "DATE", defaultValue: "2026-12-26" }),
      field({
        fieldType: "SELECT",
        options: "Desktop\nLaptop\n",
        defaultValue: "Laptop",
      }),
    ]) {
      const parsed = createTemplateFieldFormSchema.parse(values);
      expect(parsed.defaultValue).toBe(values.defaultValue);
      expect(
        createTemplateFieldInput.safeParse({
          ...parsed,
          templateId: 1,
          order: 1,
        }).success,
      ).toBe(true);
    }
  });

  it("drops a default that is no longer among the choices", () => {
    expect(
      createTemplateFieldFormSchema.parse(
        field({
          fieldType: "SELECT",
          options: "Desktop\nNotebook",
          defaultValue: "Laptop",
        }),
      ).defaultValue,
    ).toBeNull();
  });
});

describe("createTemplateTaskFormSchema", () => {
  const step = (
    values: Partial<TemplateTaskFormInput>,
  ): TemplateTaskFormInput => ({
    task: "Dienste prüfen",
    description: "Mit `systemctl status`",
    conditionFieldId: "none",
    conditionValues: [],
    assigneeId: "none",
    dueAfterDays: undefined,
    ...values,
  });

  it("passes on who takes care of the step, and until when", () => {
    expect(createTemplateTaskFormSchema.parse(step({}))).toMatchObject({
      assigneeId: null,
      dueAfterDays: null,
      condition: null,
    });
    const parsed = createTemplateTaskFormSchema.parse(
      step({ assigneeId: "12", dueAfterDays: 0 }),
    );
    expect(parsed).toMatchObject({ assigneeId: 12, dueAfterDays: 0 });
    expect(
      createTemplateTaskInput.safeParse({ ...parsed, templateId: 1, order: 1 })
        .success,
    ).toBe(true);
  });

  it("allows long instructions with several lines", () => {
    const description = `Erste Zeile\n${"x".repeat(STEP_DESCRIPTION_MAX - 12)}`;
    expect(
      createTemplateTaskFormSchema.parse(step({ description })).description,
    ).toBe(description);
    expect(
      createTemplateTaskFormSchema.safeParse(
        step({ description: `${description}x` }),
      ).success,
    ).toBe(false);
  });
});

describe("processScheduleFormSchema", () => {
  const schedule: ProcessScheduleFormInput = {
    frequency: "MONTHLY",
    interval: 1,
    weekday: "1",
    dayOfMonth: 1,
    month: "1",
    startDate: "2027-01-01",
    assigneeId: "none",
    dueAfterDays: undefined,
    values: [
      { fieldId: 3, value: "srv01" },
      { fieldId: 4, value: "" },
    ],
  };

  it("sends the fixed values along", () => {
    const parsed = processScheduleFormSchema.parse(schedule);
    expect(parsed).toMatchObject({
      assigneeId: null,
      dueAfterDays: null,
      values: schedule.values,
    });
    expect(
      createProcessScheduleInput.safeParse({ ...parsed, templateId: 1 })
        .success,
    ).toBe(true);
  });
});
