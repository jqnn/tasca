import { describe, expect, it } from "vitest";
import { createTranslator } from "next-intl";
import messages from "~/messages/en-US";
import type { ProcessDetail } from "~/types/api";
import { buildProcessReport } from "~/server/pdf/process-report";

const t = createTranslator({
  locale: "en-US",
  messages,
});

const lena = { id: 2, userName: "lena", displayName: "Lena Krause" };
const omar = { id: 3, userName: "omar", displayName: null };

function step(overrides: Partial<ProcessDetail["InstanceTask"][number]>) {
  return {
    id: 1,
    order: 1,
    title: "Check the backup",
    description: "",
    status: "OPEN",
    note: null,
    assignee: null,
    dueDate: null,
    completedAt: null,
    completedBy: null,
    conditionFieldId: null,
    conditionValues: null,
    ...overrides,
  } as ProcessDetail["InstanceTask"][number];
}

function process(overrides: Partial<ProcessDetail> = {}) {
  return {
    id: 5,
    status: "OPEN",
    createdAt: new Date("2026-12-10T08:00:00Z"),
    closedAt: null,
    cancelReason: null,
    dueDate: null,
    scheduleId: null,
    template: { id: 9, name: "Restore test", description: null, version: 1 },
    createdBy: lena,
    assignee: null,
    closedBy: null,
    InstanceField: [],
    InstanceTask: [],
    Signature: null,
    changedAfterSigning: null,
    ...overrides,
  } as unknown as ProcessDetail;
}

const report = (overrides?: Partial<ProcessDetail>) =>
  buildProcessReport(process(overrides), t, "en-US");
const metaOf = (overrides?: Partial<ProcessDetail>) =>
  Object.fromEntries(
    report(overrides).meta.map(({ label, value }) => [label, value]),
  );

describe("buildProcessReport", () => {
  it("tells who completed a process", () => {
    const meta = metaOf({
      status: "COMPLETED",
      closedAt: new Date("2026-12-11T09:30:00Z"),
      closedBy: omar,
    });
    expect(meta.Status).toBe("Completed");
    expect(meta.Completed).toMatch(/^Dec 1\d, 2026.* by omar$/);
    expect(meta).not.toHaveProperty("Reason");
  });

  it("tells who cancelled a process, and why", () => {
    const meta = metaOf({
      status: "CANCELLED",
      closedAt: new Date("2026-12-11T09:30:00Z"),
      closedBy: lena,
      cancelReason: "Started twice",
    });
    expect(meta.Status).toBe("Cancelled");
    expect(meta.Cancelled).toMatch(/ by Lena Krause$/);
    expect(meta.Reason).toBe("Started twice");
    expect(meta).not.toHaveProperty("Completed");
  });

  it("shows people and dates of open steps, and instructions without marks", () => {
    const { steps } = report({
      InstanceTask: [
        step({
          description: "See the [wiki](https://wiki.example.com)\n`ping srv01`",
          assignee: omar,
          dueDate: new Date("2026-12-20T00:00:00Z"),
        }),
        step({ id: 2, order: 2, assignee: lena }),
        step({ id: 3, order: 3 }),
        step({
          id: 4,
          order: 4,
          status: "COMPLETED",
          completedAt: new Date("2026-12-11T09:30:00Z"),
          completedBy: lena,
          assignee: omar,
        }),
      ],
    });
    expect(steps[0]).toMatchObject({
      description: "See the wiki (https://wiki.example.com)\nping srv01",
      meta: "Assignee: omar · Due on Dec 20, 2026",
    });
    expect(steps[1]!.meta).toBe("Assignee: Lena Krause");
    expect(steps[2]!.meta).toBeNull();
    // done: only who did it still matters
    expect(steps[3]!.meta).toMatch(/^Done by Lena Krause on /);
  });

  describe("signature", () => {
    const signature = {
      id: 1,
      signature: "data:image/png;base64,AAAA",
      signerName: "Mara Vogt",
      signedAt: new Date("2026-12-11T09:30:00Z"),
      signedBy: lena,
    };
    const notesOf = (
      overrides: Partial<typeof signature> | null,
      changedAfterSigning: Date | null = null,
    ) =>
      report({
        Signature: { ...signature, ...overrides } as never,
        changedAfterSigning,
      }).signature?.notes;

    it("names the signer, and the account when it is another person's", () => {
      expect(notesOf({})).toEqual([
        expect.stringMatching(/^Signed by Mara Vogt on Dec 1\d, 2026/),
        "Saved with the account of Lena Krause",
      ]);
      expect(notesOf({ signerName: "Lena Krause" })).toHaveLength(1);
    });

    it("mentions changes made after signing", () => {
      expect(
        notesOf(
          { signerName: "Lena Krause" },
          new Date("2026-12-12T07:00:00Z"),
        ),
      ).toEqual([
        expect.stringMatching(/^Signed by Lena Krause/),
        expect.stringMatching(/^Details were changed after signing/),
      ]);
    });

    it("does not expect a signature any more once the process is closed", () => {
      const emptyTextOf = (status: ProcessDetail["status"]) =>
        report({
          status,
          Signature: { ...signature, signature: null } as never,
        }).signature?.emptyText;
      expect(emptyTextOf("OPEN")).toBe("Not signed yet.");
      expect(emptyTextOf("CANCELLED")).toBe("Not signed.");
    });

    it("says nothing about signatures without a time, or without signature", () => {
      expect(
        notesOf({ signedAt: null as never, signerName: null as never }),
      ).toEqual([]);
      expect(notesOf({ signature: null as never })).toEqual([]);
      expect(report().signature).toBeNull();
    });
  });
});
