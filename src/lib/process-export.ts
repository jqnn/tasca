/** The CSV export of a team's processes. Client-safe. */
import type { FieldType, ProcessStatus } from "@prisma/client";
import { csvFile, csvNumber } from "~/lib/csv";

type Person = { userName: string; displayName: string | null } | null;

/** A process as `instance.export` returns it. */
export type ExportedProcess = {
  id: number;
  status: ProcessStatus;
  createdAt: Date;
  closedAt: Date | null;
  cancelReason: string | null;
  dueDate: Date | null;
  template: { name: string };
  createdBy: Person;
  assignee: Person;
  closedBy: Person;
  Signature: { signerName: string | null; signedAt: Date | null } | null;
  InstanceField: { label: string; value: string; fieldType: FieldType }[];
  progress: { done: number; total: number };
};

/** The columns every process has, in the order of the file. */
export const PROCESS_EXPORT_COLUMNS = [
  "number",
  "template",
  "status",
  "startedAt",
  "startedBy",
  "assignee",
  "dueDate",
  "closedAt",
  "closedBy",
  "cancelReason",
  "stepsDone",
  "steps",
  "signer",
  "signedAt",
] as const;
type Column = (typeof PROCESS_EXPORT_COLUMNS)[number];

const two = (value: number) => String(value).padStart(2, "0");

/** `YYYY-MM-DD HH:mm` in the local time zone: sorts well, and is a date. */
function localTime(date: Date | null) {
  if (!date) return "";
  const day = [
    date.getFullYear(),
    two(date.getMonth() + 1),
    two(date.getDate()),
  ].join("-");
  return `${day} ${two(date.getHours())}:${two(date.getMinutes())}`;
}

const nameOf = (person: Person) =>
  person ? (person.displayName ?? person.userName) : "";

/**
 * One row per process. Fields get a column per label, in the order they first
 * occur: templates have different fields, and change over time.
 */
export function processesCsv(
  processes: readonly ExportedProcess[],
  options: {
    locale: string;
    headers: Record<Column, string>;
    status: (status: ProcessStatus) => string;
  },
) {
  const labels = new Set<string>();
  const values = processes.map((process) => {
    const byLabel = new Map<string, string>();
    for (const { label, value, fieldType } of process.InstanceField) {
      // two fields of a process may have the same label
      let column = label;
      for (let count = 2; byLabel.has(column); count++) {
        column = `${label} (${count})`;
      }
      labels.add(column);
      byLabel.set(
        column,
        fieldType === "NUMBER" ? csvNumber(value, options.locale) : value,
      );
    }
    return byLabel;
  });

  const cells = (process: ExportedProcess): Record<Column, string> => ({
    number: String(process.id),
    template: process.template.name,
    status: options.status(process.status),
    startedAt: localTime(process.createdAt),
    startedBy: nameOf(process.createdBy),
    assignee: nameOf(process.assignee),
    // a calendar day, stored as midnight UTC
    dueDate: process.dueDate?.toISOString().slice(0, 10) ?? "",
    closedAt: localTime(process.closedAt),
    closedBy: nameOf(process.closedBy),
    cancelReason: process.cancelReason ?? "",
    stepsDone: String(process.progress.done),
    steps: String(process.progress.total),
    signer: process.Signature?.signerName ?? "",
    signedAt: localTime(process.Signature?.signedAt ?? null),
  });

  return csvFile(
    [
      [
        ...PROCESS_EXPORT_COLUMNS.map((column) => options.headers[column]),
        ...labels,
      ],
      ...processes.map((process, index) => {
        const row = cells(process);
        return [
          ...PROCESS_EXPORT_COLUMNS.map((column) => row[column]),
          ...[...labels].map((label) => values[index]!.get(label) ?? ""),
        ];
      }),
    ],
    options.locale,
  );
}
