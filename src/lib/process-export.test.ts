import { describe, expect, it } from "vitest";
import {
  PROCESS_EXPORT_COLUMNS,
  processesCsv,
  type ExportedProcess,
} from "~/lib/process-export";

const lena = { userName: "lena", displayName: "Lena Krause" };
const omar = { userName: "omar", displayName: null };

const process = (
  overrides: Partial<ExportedProcess> = {},
): ExportedProcess => ({
  id: 7,
  status: "OPEN",
  createdAt: new Date(2026, 11, 1, 8, 5),
  closedAt: null,
  cancelReason: null,
  dueDate: null,
  template: { name: "Restore test" },
  createdBy: lena,
  assignee: null,
  closedBy: null,
  Signature: null,
  InstanceField: [],
  progress: { done: 1, total: 3 },
  ...overrides,
});

const headers = Object.fromEntries(
  PROCESS_EXPORT_COLUMNS.map((column) => [column, column]),
) as Record<(typeof PROCESS_EXPORT_COLUMNS)[number], string>;

function table(processes: ExportedProcess[], locale = "en-US") {
  const separator = locale === "de-DE" ? ";" : ",";
  const [head, ...rows] = processesCsv(processes, {
    locale,
    headers,
    status: (status) => status.toLowerCase(),
  })
    .slice(1)
    .trimEnd()
    .split("\r\n")
    .map((line) => line.split(separator));
  return rows.map((row) =>
    Object.fromEntries(head!.map((name, index) => [name, row[index]])),
  );
}

describe("processesCsv", () => {
  it("has everything about a process in its row", () => {
    const [open, done, cancelled] = table([
      process(),
      process({
        id: 8,
        status: "COMPLETED",
        closedAt: new Date(2026, 11, 2, 17, 30),
        closedBy: omar,
        assignee: omar,
        dueDate: new Date("2026-12-03T00:00:00Z"),
        progress: { done: 3, total: 3 },
        Signature: {
          signerName: "Mara Vogt",
          signedAt: new Date(2026, 11, 2, 17, 29),
        },
      }),
      process({
        id: 9,
        status: "CANCELLED",
        closedAt: new Date(2026, 11, 2, 9, 0),
        closedBy: lena,
        cancelReason: "Started twice",
        Signature: { signerName: null, signedAt: null },
      }),
    ]);
    expect(open).toMatchObject({
      number: "7",
      template: "Restore test",
      status: "open",
      startedAt: "2026-12-01 08:05",
      startedBy: "Lena Krause",
      assignee: "",
      dueDate: "",
      closedAt: "",
      stepsDone: "1",
      steps: "3",
      signer: "",
    });
    expect(done).toMatchObject({
      assignee: "omar",
      dueDate: "2026-12-03",
      closedAt: "2026-12-02 17:30",
      closedBy: "omar",
      signer: "Mara Vogt",
      signedAt: "2026-12-02 17:29",
    });
    expect(cancelled).toMatchObject({
      status: "cancelled",
      closedBy: "Lena Krause",
      cancelReason: "Started twice",
      signedAt: "",
    });
  });

  it("has a column per field label, whatever template it is from", () => {
    const rows = table([
      process({
        InstanceField: [
          { label: "Server", value: "SRV-01", fieldType: "TEXT" },
          { label: "Size", value: "1.5", fieldType: "NUMBER" },
        ],
      }),
      process({
        id: 8,
        InstanceField: [
          { label: "Size", value: "2", fieldType: "NUMBER" },
          { label: "Note", value: "first", fieldType: "TEXT" },
          { label: "Note", value: "second", fieldType: "TEXT" },
        ],
      }),
    ]);
    expect(Object.keys(rows[0]!).slice(PROCESS_EXPORT_COLUMNS.length)).toEqual([
      "Server",
      "Size",
      "Note",
      "Note (2)",
    ]);
    expect(rows[0]).toMatchObject({ Server: "SRV-01", Size: "1.5", Note: "" });
    expect(rows[1]).toMatchObject({
      Server: "",
      Size: "2",
      Note: "first",
      "Note (2)": "second",
    });
  });

  it("writes numbers, not text, the way the language does", () => {
    const [row] = table(
      [
        process({
          InstanceField: [
            { label: "Size", value: "1.5", fieldType: "NUMBER" },
            { label: "Version", value: "1.5", fieldType: "TEXT" },
          ],
        }),
      ],
      "de-DE",
    );
    expect(row).toMatchObject({ Size: "1,5", Version: "1.5" });
  });

  it("is only a header without processes", () => {
    expect(table([])).toEqual([]);
  });
});
