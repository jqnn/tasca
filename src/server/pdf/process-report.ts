import "server-only";

import type { Translator } from "~/lib/i18n";
import type { ProcessDetail } from "~/types/api";
import { isStepVisible } from "~/lib/process-fields";
import { dateToIsoDate } from "~/lib/validators/project";
import { blackenSignature } from "~/server/pdf/signature-ink";
import type { ProcessReport } from "~/server/pdf/process-pdf";

type User = { userName: string; displayName: string | null };

const nameOf = (user: User) => user.displayName ?? user.userName;

/** Translates and formats a process (as `instance.find` returns it) for its PDF. */
export function buildProcessReport(
  process: ProcessDetail,
  t: Translator,
  locale: string,
  now = new Date(),
): ProcessReport {
  // an empty TZ means the system time zone, like no TZ at all
  const configuredZone = globalThis.process.env.TZ;
  const timeZone = configuredZone === "" ? undefined : configuredZone;
  const dateTime = (date: Date) =>
    new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone,
    }).format(date);
  // calendar days are stored as midnight UTC
  const day = (date: Date) =>
    new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(date);

  const fields = [...process.InstanceField].sort(
    (a, b) => a.order - b.order || a.id - b.id,
  );
  const identity = fields[0]?.value.trim() ? fields[0].value.trim() : null;
  const unknown = t("team.pdf.unknown");

  const meta = [
    { label: t("team.pdf.template"), value: process.template.name },
    {
      label: t("team.pdf.status"),
      value: t(
        process.status === "COMPLETED"
          ? "common.statuses.completed"
          : "common.statuses.open",
      ),
    },
    {
      label: t("team.pdf.startedBy"),
      value: process.createdBy ? nameOf(process.createdBy) : unknown,
    },
    { label: t("team.pdf.startedAt"), value: dateTime(process.createdAt) },
  ];
  if (process.scheduleId !== null) {
    meta.push({ label: t("team.pdf.origin"), value: t("team.pdf.recurring") });
  }
  if (process.closedAt) {
    meta.push({
      label: t("team.pdf.completedAt"),
      value: dateTime(process.closedAt),
    });
  }
  if (process.assignee) {
    meta.push({
      label: t("team.pdf.assignee"),
      value: nameOf(process.assignee),
    });
  }
  if (process.dueDate) {
    meta.push({ label: t("team.pdf.dueDate"), value: day(process.dueDate) });
  }

  const steps = [...process.InstanceTask].sort(
    (a, b) => a.order - b.order || a.id - b.id,
  );
  const visible = steps.filter((step) =>
    isStepVisible(step, process.InstanceField),
  );

  return {
    title: identity ?? process.template.name,
    subtitle: identity
      ? process.template.name
      : (process.template.description ?? ""),
    meta,
    fieldsTitle: t("team.pdf.details"),
    fields: fields.map((field) => ({
      label: field.label,
      value:
        field.fieldType === "DATE" && /^\d{4}-\d{2}-\d{2}$/.test(field.value)
          ? day(new Date(`${field.value}T00:00:00Z`))
          : field.value,
    })),
    stepsTitle: t("team.pdf.steps"),
    steps: visible.map((step) => {
      const state =
        step.status === "COMPLETED"
          ? ("done" as const)
          : step.status === "SKIPPED"
            ? ("skipped" as const)
            : ("open" as const);
      let stepMeta: string | null = null;
      if (state !== "open" && step.completedAt) {
        const date = dateTime(step.completedAt);
        const name = step.completedBy ? nameOf(step.completedBy) : null;
        stepMeta =
          state === "done"
            ? name
              ? t("team.pdf.done", { name, date })
              : t("team.pdf.doneUnknown", { date })
            : name
              ? t("team.pdf.skipped", { name, date })
              : t("team.pdf.skippedUnknown", { date });
      }
      return {
        title: step.title,
        description: step.description,
        state,
        meta: stepMeta,
        note: step.note,
      };
    }),
    stepsHint:
      steps.length > visible.length
        ? t("team.pdf.hidden", { count: steps.length - visible.length })
        : null,
    signature: process.Signature
      ? {
          title: t("team.pdf.signature"),
          image: signatureImage(process.Signature.signature),
          emptyText: t("team.pdf.notSigned"),
        }
      : null,
    footer: (page, pages) =>
      t("team.pdf.footer", {
        date: dateTime(now),
        page,
        pages,
      }),
  };
}

function signatureImage(dataUrl: string | null) {
  const match = dataUrl?.match(/^data:image\/png;base64,(.+)$/);
  if (!match) return null;
  return blackenSignature(Buffer.from(match[1]!, "base64"));
}

/** File name of a process PDF, e.g. `PC-0142_2026-12-15.pdf`. */
export function processPdfFileName(process: ProcessDetail) {
  const first = [...process.InstanceField].sort(
    (a, b) => a.order - b.order || a.id - b.id,
  )[0];
  const firstValue = first?.value.trim() ?? "";
  const base = (firstValue === "" ? process.template.name : firstValue)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  const date = dateToIsoDate(process.closedAt ?? process.createdAt);
  return `${base || "process"}_${date}.pdf`;
}
