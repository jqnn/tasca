import { beforeEach, describe, expect, it, vi } from "vitest";
import type { db as appDb } from "~/server/db";

const mail = vi.hoisted(() => ({
  configured: true,
  sendMail: vi.fn(
    async (_mail: { to: string; subject: string; text: string }) => true,
  ),
}));

vi.mock("~/server/mail", () => ({
  isMailConfigured: () => mail.configured,
  sendMail: mail.sendMail,
}));

import {
  notifyProcessAssigned,
  processTitle,
  sendDueDigests,
} from "~/server/notifications";

const day = (value: string) => new Date(`${value}T00:00:00Z`);

const lena = {
  id: 5,
  userName: "lena",
  displayName: "Lena Krause",
  email: "lena@example.com",
  emailNotifications: true,
  active: true,
  locale: "de-DE",
};

function createDb(overrides: Record<string, unknown> = {}) {
  const db = {
    setting: { findMany: vi.fn(async () => []) },
    instanceTemplate: {
      findUnique: vi.fn(async () => ({
        id: 99,
        teamId: 7,
        dueDate: day("2026-12-18"),
        scheduleId: null,
        team: { name: "IT" },
        template: { name: "Workstation" },
        assignee: lena,
        InstanceField: [{ id: 1, value: "PC-0142", order: 1 }],
      })),
      findMany: vi.fn(async () => []),
    },
    projectTask: { findMany: vi.fn(async () => []) },
    user: {
      findUnique: vi.fn(async () => ({ userName: "jan", displayName: null })),
      findMany: vi.fn(async () => [lena]),
    },
    ...overrides,
  };
  return { db, client: db as unknown as typeof appDb };
}

beforeEach(() => {
  mail.configured = true;
  mail.sendMail.mockClear();
});

describe("processTitle", () => {
  it("adds the first filled field to the template name", () => {
    expect(
      processTitle({
        template: { name: "Workstation" },
        InstanceField: [
          { id: 2, value: "Laptop", order: 2 },
          { id: 1, value: " ", order: 1 },
        ],
      }),
    ).toBe("Workstation – Laptop");
  });
});

describe("notifyProcessAssigned", () => {
  it("e-mails the assignee in their language", async () => {
    const { client } = createDb();

    await notifyProcessAssigned(client, { instanceId: 99, actorId: 3 });

    expect(mail.sendMail).toHaveBeenCalledTimes(1);
    const sent = mail.sendMail.mock.calls[0]![0];
    expect(sent.to).toBe("lena@example.com");
    expect(sent.subject).toBe(
      "[tasca] Prozess an dich zugewiesen: Workstation – PC-0142",
    );
    expect(sent.text).toContain("Hallo Lena Krause,");
    expect(sent.text).toContain(
      "jan hat dir den Prozess „Workstation – PC-0142“ im Team IT zugewiesen.",
    );
    expect(sent.text).toContain("Fällig: 18.12.2026");
  });

  it("does not e-mail people about their own assignments", async () => {
    const { client } = createDb();
    await notifyProcessAssigned(client, { instanceId: 99, actorId: 5 });
    expect(mail.sendMail).not.toHaveBeenCalled();
  });

  it("respects the user's choice and the instance setting", async () => {
    const optedOut = createDb();
    optedOut.db.instanceTemplate.findUnique.mockResolvedValueOnce({
      ...(await optedOut.db.instanceTemplate.findUnique()),
      assignee: { ...lena, emailNotifications: false },
    });
    await notifyProcessAssigned(optedOut.client, {
      instanceId: 99,
      actorId: 3,
    });

    const disabled = createDb({
      setting: {
        findMany: vi.fn(async () => [
          { key: "emailNotifications", value: false },
        ]),
      },
    });
    await notifyProcessAssigned(disabled.client, {
      instanceId: 99,
      actorId: 3,
    });

    mail.configured = false;
    await notifyProcessAssigned(createDb().client, {
      instanceId: 99,
      actorId: 3,
    });

    expect(mail.sendMail).not.toHaveBeenCalled();
  });

  it("never throws, also when sending fails", async () => {
    mail.sendMail.mockRejectedValueOnce(new Error("SMTP down"));
    await expect(
      notifyProcessAssigned(createDb().client, { instanceId: 99, actorId: 3 }),
    ).resolves.toBeUndefined();
  });
});

describe("sendDueDigests", () => {
  it("sends one e-mail per user with overdue and due work", async () => {
    const { db, client } = createDb();
    db.instanceTemplate.findMany.mockResolvedValue([
      {
        id: 99,
        teamId: 7,
        dueDate: day("2026-12-14"),
        assigneeId: 5,
        team: { name: "IT" },
        template: { name: "Workstation" },
        InstanceField: [],
      },
    ] as never);
    db.projectTask.findMany.mockResolvedValue([
      {
        id: 12,
        task: "Order boxes",
        dueDate: day("2026-12-16"),
        editorId: 5,
        project: {
          id: 4,
          name: "Office move",
          teamId: 7,
          team: { name: "IT" },
        },
      },
    ] as never);

    await expect(sendDueDigests(client, day("2026-12-16"))).resolves.toBe(1);

    const sent = mail.sendMail.mock.calls[0]![0];
    expect(sent.subject).toBe("[tasca] 2 Einträge sind fällig");
    expect(sent.text).toMatch(
      /Überfällig\n- Prozess „Workstation“ \(IT\), fällig am 14\.12\.2026/,
    );
    expect(sent.text).toMatch(
      /Heute fällig\n- Aufgabe „Order boxes“ im Projekt „Office move“ \(IT\)/,
    );
  });

  it("sends nothing without due work", async () => {
    const { client } = createDb();
    await expect(sendDueDigests(client, day("2026-12-16"))).resolves.toBe(0);
    expect(mail.sendMail).not.toHaveBeenCalled();
  });
});
