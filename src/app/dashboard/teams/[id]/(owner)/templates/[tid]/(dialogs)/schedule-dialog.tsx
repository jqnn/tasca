"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { type Control, useWatch } from "react-hook-form";
import { api, type RouterOutputs } from "~/trpc/react";
import { FormDialog } from "~/components/forms/form-dialog";
import {
  SelectField,
  type SelectFieldProps,
} from "~/components/forms/select-field";
import { NumberField } from "~/components/forms/number-field";
import { DateField } from "~/components/forms/date-field";
import {
  processScheduleFormSchema,
  type ProcessScheduleFormInput,
  type ProcessScheduleFormOutput,
} from "~/components/forms/schemas";
import {
  localToday,
  SCHEDULE_FREQUENCIES,
  SCHEDULE_INTERVAL_MAX,
  upcomingOccurrences,
} from "~/lib/process-schedule";
import { dateToIsoDate, isoDate, isoDateToDate } from "~/lib/validators";
import { DUE_AFTER_DAYS_MAX } from "~/lib/validators/limits";
import { personName } from "~/components/instance/process-people";

export type ProcessSchedule =
  RouterOutputs["processSchedule"]["findByTemplate"][number];

/** A Monday, to name weekdays with `Intl` (1 = Monday … 7 = Sunday). */
const MONDAY = Date.UTC(2024, 0, 1);
const DAY_MS = 24 * 60 * 60 * 1000;

/** Localized weekday and month names for the selects and descriptions. */
export function useCalendarNames() {
  const format = useFormatter();
  return React.useMemo(
    () => ({
      weekday: (weekday: number) =>
        format.dateTime(new Date(MONDAY + (weekday - 1) * DAY_MS), {
          weekday: "long",
          timeZone: "UTC",
        }),
      month: (month: number) =>
        format.dateTime(new Date(Date.UTC(2024, month - 1, 1)), {
          month: "long",
          timeZone: "UTC",
        }),
    }),
    [format],
  );
}

function defaultValues(
  schedule: ProcessSchedule | null,
): ProcessScheduleFormInput {
  const today = localToday();
  if (!schedule) {
    return {
      frequency: "MONTHLY",
      interval: 1,
      weekday: "1",
      dayOfMonth: 1,
      month: "1",
      startDate: dateToIsoDate(today),
      assigneeId: "none",
      dueAfterDays: undefined,
    };
  }
  return {
    frequency: schedule.frequency,
    interval: schedule.interval,
    weekday: String(schedule.weekday ?? 1),
    dayOfMonth: schedule.dayOfMonth ?? 1,
    month: String(schedule.month ?? 1),
    startDate: dateToIsoDate(schedule.startDate),
    assigneeId:
      schedule.assigneeId !== null ? String(schedule.assigneeId) : "none",
    dueAfterDays: schedule.dueAfterDays ?? undefined,
  };
}

/** Creates a schedule for `templateId`, or edits `schedule`. */
export default function ScheduleDialog({
  templateId,
  teamId,
  schedule,
  open,
  setOpen,
  onSaved,
}: {
  templateId: number;
  teamId: number;
  schedule: ProcessSchedule | null;
  open: boolean;
  setOpen: (open: boolean) => void;
  onSaved: () => void;
}) {
  const t = useTranslations();
  const names = useCalendarNames();
  const createMutation = api.processSchedule.create.useMutation();
  const updateMutation = api.processSchedule.update.useMutation();
  const members = api.teamMember.findAll.useQuery({ id: teamId });
  const memberOptions = [
    { value: "none", label: t("team.process.unassigned") },
    ...(members.data ?? []).map((member) => ({
      value: String(member.userId),
      label: personName(member.user),
    })),
  ];
  // the assignee may have left the team since
  if (
    schedule?.assignee &&
    !memberOptions.some(
      (option) => option.value === String(schedule.assigneeId),
    )
  ) {
    memberOptions.push({
      value: String(schedule.assignee.id),
      label: personName(schedule.assignee),
    });
  }

  const frequencyOptions = SCHEDULE_FREQUENCIES.map((frequency) => ({
    value: frequency,
    label: t(`forms.schedule.frequencies.${frequency}`),
  }));
  const weekdayOptions = [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
    value: String(weekday),
    label: names.weekday(weekday),
  }));
  const monthOptions = Array.from({ length: 12 }, (_, index) => ({
    value: String(index + 1),
    label: names.month(index + 1),
  }));

  return (
    <FormDialog
      open={open}
      setOpen={setOpen}
      title={t(
        schedule ? "forms.schedule.editTitle" : "forms.schedule.createTitle",
      )}
      description={t("forms.schedule.description")}
      submitLabel={t(schedule ? "common.save" : "common.add")}
      schema={processScheduleFormSchema}
      defaultValues={defaultValues(schedule)}
      onSubmit={async (values) => {
        if (schedule) {
          await updateMutation.mutateAsync({ ...values, id: schedule.id });
        } else {
          await createMutation.mutateAsync({ ...values, templateId });
        }
        onSaved();
        setOpen(false);
      }}
    >
      {({ control }) => (
        <ScheduleFields
          control={control}
          frequencyOptions={frequencyOptions}
          weekdayOptions={weekdayOptions}
          monthOptions={monthOptions}
          memberOptions={memberOptions}
          membersQuery={members}
        />
      )}
    </FormDialog>
  );
}

type ScheduleControl = Control<
  ProcessScheduleFormInput,
  unknown,
  ProcessScheduleFormOutput
>;

type Option = { value: string; label: string };

function ScheduleFields({
  control,
  frequencyOptions,
  weekdayOptions,
  monthOptions,
  memberOptions,
  membersQuery,
}: {
  control: ScheduleControl;
  frequencyOptions: Option[];
  weekdayOptions: Option[];
  monthOptions: Option[];
  memberOptions: Option[];
  membersQuery: SelectFieldProps<
    ProcessScheduleFormInput,
    ProcessScheduleFormOutput,
    "assigneeId"
  >["query"];
}) {
  const t = useTranslations();
  const values = useWatch({ control });
  const frequency = values.frequency ?? "MONTHLY";

  return (
    <>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <SelectField
          control={control}
          name="frequency"
          label={t("forms.schedule.frequency")}
          options={frequencyOptions}
          required
        />
        <NumberField
          control={control}
          name="interval"
          label={t("forms.schedule.interval")}
          min={1}
          max={SCHEDULE_INTERVAL_MAX}
          description={t(`forms.schedule.intervalHint.${frequency}`)}
          required
        />
      </div>

      {frequency === "WEEKLY" && (
        <SelectField
          control={control}
          name="weekday"
          label={t("forms.schedule.weekday")}
          options={weekdayOptions}
          required
        />
      )}

      {(frequency === "MONTHLY" || frequency === "YEARLY") && (
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <NumberField
            control={control}
            name="dayOfMonth"
            label={t("forms.schedule.dayOfMonth")}
            min={1}
            max={31}
            description={t("forms.schedule.dayOfMonthHint")}
            required
          />
          {frequency === "YEARLY" && (
            <SelectField
              control={control}
              name="month"
              label={t("forms.schedule.month")}
              options={monthOptions}
              required
            />
          )}
        </div>
      )}

      <DateField
        control={control}
        name="startDate"
        label={t("forms.schedule.startDate")}
        description={t("forms.schedule.startDateHint")}
        required
      />

      <div className="grid items-start gap-4 sm:grid-cols-2">
        <SelectField
          control={control}
          name="assigneeId"
          label={t("forms.schedule.assignee")}
          options={memberOptions}
          query={membersQuery}
        />
        <NumberField
          control={control}
          name="dueAfterDays"
          label={t("forms.schedule.dueAfterDays")}
          description={t("forms.schedule.dueAfterDaysHint")}
          min={0}
          max={DUE_AFTER_DAYS_MAX}
        />
      </div>

      <SchedulePreview values={values} />
    </>
  );
}

/** The next three days the rule as entered would start a process. */
function SchedulePreview({
  values,
}: {
  values: Partial<ProcessScheduleFormInput>;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const parsed = processScheduleFormSchema.safeParse(values);
  if (!parsed.success || !isoDate.safeParse(parsed.data.startDate).success) {
    return null;
  }

  const start = isoDateToDate(parsed.data.startDate);
  const dates = upcomingOccurrences(parsed.data, start, localToday(), 3);

  return (
    <div className="bg-muted/50 rounded-md px-3 py-2.5 text-sm">
      <p className="font-medium">{t("forms.schedule.preview")}</p>
      <ul className="text-muted-foreground mt-1 tabular-nums">
        {dates.map((date) => (
          <li key={date.getTime()}>
            {format.dateTime(date, {
              weekday: "short",
              day: "numeric",
              month: "long",
              year: "numeric",
              timeZone: "UTC",
            })}
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground mt-1 text-xs">
        {t("team.schedules.timeHint")}
      </p>
    </div>
  );
}
