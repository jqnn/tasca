"use client";

import * as React from "react";
import Link from "next/link";
import { type ColumnDef } from "@tanstack/react-table";
import { useFormatter, useTranslations } from "next-intl";
import type { TemplateField } from "@prisma/client";
import { IconRepeat } from "@tabler/icons-react";
import { api } from "~/trpc/react";
import { DataTable } from "~/components/table/data-table";
import { CellText } from "~/components/table/table";
import TableActions from "~/components/table/table-actions";
import { ConfirmDeleteDialog } from "~/components/dialogs/delete-dialog";
import { Button } from "~/components/ui/button";
import { Switch } from "~/components/ui/switch";
import { StatusBadge } from "~/components/ui/status-badge";
import { isIsoDate } from "~/lib/process-fields";
import { showErrorToast, showToast } from "~/lib/utils";
import { isoDateToDate } from "~/lib/validators/project";
import ScheduleDialog, {
  type ProcessSchedule,
  useCalendarNames,
} from "~/app/dashboard/teams/[id]/(owner)/templates/[tid]/(dialogs)/schedule-dialog";

/** "Every month on the 1st", "Every 2 weeks on Monday", … */
export function useScheduleText() {
  const t = useTranslations("team.schedules.rule");
  const format = useFormatter();
  const names = useCalendarNames();

  return React.useCallback(
    (schedule: ProcessSchedule) => {
      const interval = schedule.interval;
      switch (schedule.frequency) {
        case "DAILY":
          return t("DAILY", { interval });
        case "WEEKLY":
          return t("WEEKLY", {
            interval,
            weekday: names.weekday(schedule.weekday ?? 1),
          });
        case "MONTHLY": {
          const day = schedule.dayOfMonth ?? 1;
          return day >= 31
            ? t("MONTHLY_LAST", { interval })
            : t("MONTHLY", { interval, day });
        }
        case "YEARLY":
          return t("YEARLY", {
            interval,
            // a leap year, so 29 February has a name
            date: format.dateTime(
              new Date(
                Date.UTC(
                  2024,
                  (schedule.month ?? 1) - 1,
                  schedule.dayOfMonth ?? 1,
                ),
              ),
              { day: "numeric", month: "long", timeZone: "UTC" },
            ),
          });
      }
    },
    [t, format, names],
  );
}

export default function TemplateSchedules({
  templateId,
  teamId,
  fields,
  active,
}: {
  templateId: number;
  teamId: number;
  fields: TemplateField[];
  /** Deactivated templates get no new schedules; existing ones wait. */
  active: boolean;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const scheduleText = useScheduleText();
  const utils = api.useUtils();
  const query = api.processSchedule.findByTemplate.useQuery({ templateId });
  const schedules = query.data;
  const sortedFields = React.useMemo(
    () => [...fields].sort((a, b) => a.order - b.order),
    [fields],
  );

  const [dialog, setDialog] = React.useState<{
    schedule: ProcessSchedule | null;
  } | null>(null);
  const [deleteId, setDeleteId] = React.useState<number | null>(null);

  const refresh = React.useCallback(
    () => utils.processSchedule.findByTemplate.invalidate({ templateId }),
    [utils, templateId],
  );

  const deleteMutation = api.processSchedule.delete.useMutation();
  const setActive = api.processSchedule.setActive.useMutation({
    onSuccess: async (schedule) => {
      showToast(
        t(
          schedule.active
            ? "team.schedules.toggled.active"
            : "team.schedules.toggled.paused",
        ),
      );
      // still pending until the list is up to date, see `isActive`
      await refresh();
    },
    onError: (error) => showErrorToast(t, error),
  });

  // show the new state right away; it falls back when saving fails
  const { mutate: toggle, isPending: toggling, variables } = setActive;
  const isActive = React.useCallback(
    (schedule: ProcessSchedule) =>
      toggling && variables.id === schedule.id
        ? variables.active
        : schedule.active,
    [toggling, variables],
  );

  const day = React.useCallback(
    (date: Date) =>
      format.dateTime(date, {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
        // calendar days, stored as midnight UTC
        timeZone: "UTC",
      }),
    [format],
  );

  /** "Server: srv-01, Raum: 2.14", what tells schedules apart. */
  const fixedValues = React.useCallback(
    (schedule: ProcessSchedule) =>
      schedule.FieldValue.map(({ field, fieldId, value }) => {
        const type = fields.find((field) => field.id === fieldId)?.fieldType;
        return `${field.label}: ${
          type === "DATE" && isIsoDate(value)
            ? day(isoDateToDate(value))
            : value
        }`;
      }).join(", "),
    [fields, day],
  );

  const columns = React.useMemo<ColumnDef<ProcessSchedule>[]>(
    () => [
      {
        id: "rhythm",
        header: t("team.schedules.rhythm"),
        cell: ({ row }) => (
          <div className="min-w-0">
            <p className="font-medium">{scheduleText(row.original)}</p>
            <p className="text-muted-foreground text-xs">
              {t("team.schedules.since", { date: day(row.original.startDate) })}
            </p>
            {row.original.FieldValue.length > 0 && (
              <CellText className="text-muted-foreground text-xs">
                {fixedValues(row.original)}
              </CellText>
            )}
          </div>
        ),
      },
      {
        id: "nextRun",
        header: t("team.schedules.nextRun"),
        cell: ({ row }) =>
          row.original.active ? (
            <span className="tabular-nums">{day(row.original.nextRunOn)}</span>
          ) : (
            <span className="text-muted-foreground">
              {t("team.schedules.paused")}
            </span>
          ),
      },
      {
        id: "lastRun",
        header: t("team.schedules.lastRun"),
        cell: ({ row }) => {
          const last = row.original.InstanceTemplate[0];
          if (!last) {
            return (
              <span className="text-muted-foreground">
                {t("team.schedules.never")}
              </span>
            );
          }
          return (
            <Link
              href={`/dashboard/teams/${teamId}/processes/${last.id}`}
              className="inline-flex items-center gap-2 tabular-nums underline-offset-4 hover:underline"
              title={t("team.schedules.openProcess")}
            >
              {format.dateTime(last.createdAt, { dateStyle: "medium" })}
              <StatusBadge status={last.status} />
            </Link>
          );
        },
      },
      {
        id: "active",
        header: t("team.schedules.active"),
        cell: ({ row }) => (
          <Switch
            checked={isActive(row.original)}
            disabled={toggling}
            aria-label={t(
              isActive(row.original)
                ? "team.schedules.pause"
                : "team.schedules.activate",
            )}
            title={t(
              isActive(row.original)
                ? "team.schedules.pause"
                : "team.schedules.activate",
            )}
            onCheckedChange={(active) =>
              toggle({ id: row.original.id, active })
            }
          />
        ),
      },
      TableActions<ProcessSchedule>(
        t("common.table.actions"),
        (id) =>
          setDialog({
            schedule: schedules?.find((schedule) => schedule.id === id) ?? null,
          }),
        (id) => setDeleteId(id),
        null,
        {
          editLabel: t("team.schedules.edit"),
          deleteLabel: t("team.schedules.delete"),
        },
      ),
    ],
    [
      t,
      day,
      fixedValues,
      format,
      scheduleText,
      schedules,
      toggle,
      toggling,
      isActive,
      teamId,
    ],
  );

  const dialogs = (
    <>
      {dialog && (
        <ScheduleDialog
          teamId={teamId}
          fields={sortedFields}
          // a fresh form per schedule
          key={dialog.schedule?.id ?? "new"}
          templateId={templateId}
          schedule={dialog.schedule}
          open={true}
          setOpen={(open) => {
            if (!open) setDialog(null);
          }}
          onSaved={() => void refresh()}
        />
      )}
      {deleteId !== null && (
        <ConfirmDeleteDialog
          open={true}
          setOpen={(value) => {
            if (value) return;
            setDeleteId(null);
          }}
          mutation={deleteMutation}
          data={{ id: deleteId }}
          onDelete={() => void refresh()}
        />
      )}
    </>
  );

  return (
    <div className="mt-8 w-full space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-prose">
          <h2 className="font-display text-base font-semibold">
            {t("team.schedules.title")}
          </h2>
          <p className="text-muted-foreground text-sm">
            {t("team.schedules.description")}
          </p>
          {!active && (
            <p className="text-muted-foreground mt-1 text-sm font-medium">
              {t("team.schedules.templateInactive")}
            </p>
          )}
        </div>
        {active && schedules && schedules.length > 0 && (
          <Button onClick={() => setDialog({ schedule: null })}>
            <IconRepeat aria-hidden="true" />
            {t("team.schedules.new")}
          </Button>
        )}
      </div>

      <DataTable
        data={schedules}
        query={query}
        errorTitle={t("team.loadError.schedules")}
        columns={columns}
        empty={{
          icon: <IconRepeat />,
          title: t("team.schedules.emptyTitle"),
          description: t("team.schedules.empty"),
          action: active ? (
            <Button onClick={() => setDialog({ schedule: null })}>
              {t("team.schedules.new")}
            </Button>
          ) : undefined,
        }}
      />

      {dialogs}
    </div>
  );
}
