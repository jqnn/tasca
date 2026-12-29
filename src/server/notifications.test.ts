import { beforeEach, describe, expect, it, vi } from "vitest";
import type { db as appDb } from "~/server/db";

const mail = vi.hoisted(() => ({
  configured: true,
  sendMail: vi.fn(
    async (_mail: { to: string; subject: string; text: string }) => true,
  ),
}));

// links in e-mails need a public address
vi.mock("~/env", () => ({ env: { AUTH_URL: "https://tasca.example.com" } }));

vi.mock("~/server/mail", () => ({
  isMailConfigured: () => mail.configured,
  sendMail: mail.sendMail,
}));

import {
  notifyProcessAssigned,
  notifyStepsAssigned,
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
const omar = {
  ...lena,
  id: 6,
  userName: "omar",
  displayName: "Omar Haddad",
  email: "omar@example.com",
  locale: "en-US",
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
    instanceTask: { findMany: vi.fn(async () => []) },
    projectTask: { findMany: vi.fn(async () => []) },
    teamMember: {
      findMany: vi.fn(async () => [{ teamId: 7, userId: 5, role: "MEMBER" }]),
    },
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

describe("notifyStepsAssigned", () => {
  const step = (title: string, assignee: object, overrides: object = {}) => ({
    id: 40 + title.length,
    title,
    dueDate: null,
    conditionFieldId: null,
    conditionValues: null,
    assignee,
    ...overrides,
  });

  function withSteps(steps: object[], assigneeId: number | null = null) {
    const { db, client } = createDb();
    db.instanceTemplate.findUnique.mockResolvedValue({
      id: 99,
      teamId: 7,
      assigneeId,
      team: { name: "IT" },
      template: { name: "Onboarding" },
      InstanceField: [{ id: 1, value: "Laptop", order: 1 }],
      InstanceTask: steps,
    } as never);
    return { db, client };
  }

  /** Sent e-mails by address. */
  const sent = () =>
    new Map(mail.sendMail.mock.calls.map(([message]) => [message.to, message]));

  it("sends one e-mail per person with all of their steps", async () => {
    const { client } = withSteps([
      step("Create account", lena, { dueDate: day("2026-12-18") }),
      step("Hand over keys", omar),
      step("Set up e-mail", lena),
    ]);

    await notifyStepsAssigned(client, { instanceId: 99, actorId: 3 });

    expect(mail.sendMail).toHaveBeenCalledTimes(2);
    const toLena = sent().get("lena@example.com")!;
    expect(toLena.subject).toBe(
      "[tasca] 2 Schritte an dich zugewiesen: Onboarding – Laptop",
    );
    expect(toLena.text).toContain(
      "Im Prozess „Onboarding – Laptop“ im Team IT bist du für diese Schritte zuständig:\n\n- Create account, fällig am 18.12.2026\n- Set up e-mail",
    );
    // opens the process at the first of them
    expect(toLena.text).toContain(
      "https://tasca.example.com/dashboard/teams/7/processes/99#step-54\n",
    );
    const toOmar = sent().get("omar@example.com")!;
    expect(toOmar.subject).toBe("[tasca] Step assigned to you: Hand over keys");
  });

  it("leaves out steps that do not apply and the actor's own", async () => {
    const { client } = withSteps([
      step("Encrypt", lena, {
        conditionFieldId: 1,
        conditionValues: ["Desktop"],
      }),
      step("Hand over keys", omar),
    ]);

    await notifyStepsAssigned(client, { instanceId: 99, actorId: 6 });

    expect(mail.sendMail).not.toHaveBeenCalled();
  });

  it("does not write twice to the assignee of a new process", async () => {
    const steps = [step("Create account", lena)];

    // the mail about the process says enough
    await notifyStepsAssigned(withSteps(steps, 5).client, {
      instanceId: 99,
      actorId: 3,
    });
    expect(mail.sendMail).not.toHaveBeenCalled();

    // but a step someone gives them later is news
    const { db, client } = withSteps(steps, 5);
    await notifyStepsAssigned(client, {
      instanceId: 99,
      actorId: 3,
      stepIds: [801],
      assignedByActor: true,
    });
    expect(db.instanceTemplate.findUnique.mock.lastCall).toMatchObject([
      {
        select: { InstanceTask: { where: { id: { in: [801] } } } },
      },
    ]);
    expect(sent().get("lena@example.com")!.text).toContain(
      "jan hat dir im Prozess „Onboarding – Laptop“ im Team IT diesen Schritt zugewiesen:\n\n- Create account",
    );
  });

  it("goes on with the others when one e-mail fails", async () => {
    mail.sendMail.mockRejectedValueOnce(new Error("SMTP down"));
    const { client } = withSteps([step("A", lena), step("B", omar)]);

    await notifyStepsAssigned(client, { instanceId: 99, actorId: 3 });

    expect(mail.sendMail).toHaveBeenCalledTimes(2);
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

  describe("without someone responsible", () => {
    const TODAY = day("2026-12-16");
    const owner = { ...lena, id: 1, email: "owner@example.com" };
    const members = [
      { teamId: 7, userId: 1, role: "OWNER" },
      { teamId: 7, userId: 6, role: "MEMBER" },
      // manages another team
      { teamId: 8, userId: 5, role: "ADMINISTRATOR" },
    ];
    const process = (id: number, assigneeId: number | null) => ({
      id,
      teamId: 7,
      dueDate: day("2026-12-14"),
      assigneeId,
      team: { name: "IT" },
      template: { name: "Backup check" },
      InstanceField: [],
    });
    const step = (
      assigneeId: number | null,
      processAssigneeId: number | null,
      overrides: object = {},
    ) => ({
      id: 55,
      title: "Restore a file",
      dueDate: TODAY,
      assigneeId,
      conditionFieldId: null,
      conditionValues: null,
      instance: process(98, processAssigneeId),
      ...overrides,
    });

    function setup(processes: object[], steps: object[] = []) {
      const { db, client } = createDb();
      db.teamMember.findMany.mockResolvedValue(members);
      db.instanceTemplate.findMany.mockResolvedValue(processes as never);
      db.instanceTask.findMany.mockResolvedValue(steps as never);
      db.user.findMany.mockResolvedValue([owner, omar, lena]);
      return client;
    }
    const recipients = () => mail.sendMail.mock.calls.map(([m]) => m.to);

    it("tells the managers of the team about due processes", async () => {
      await expect(
        sendDueDigests(setup([process(99, null)]), TODAY),
      ).resolves.toBe(1);

      expect(recipients()).toEqual(["owner@example.com"]);
      expect(mail.sendMail.mock.calls[0]![0].text).toMatch(
        /Für diese fällige Arbeit ist niemand zuständig\..+\n\nOhne zuständige Person\n- Prozess „Backup check“ \(IT\), fällig am 14\.12\.2026/,
      );
    });

    it("counts people who left the team or are deactivated as nobody", async () => {
      // user 5 is a member of team 8 only, user 77 of none
      await sendDueDigests(setup([process(99, 5), process(98, 77)]), TODAY);
      expect(recipients()).toEqual(["owner@example.com"]);
      expect(mail.sendMail.mock.calls[0]![0].subject).toBe(
        "[tasca] 2 Einträge sind fällig",
      );
    });

    it("does not bother the managers when someone is responsible", async () => {
      await sendDueDigests(setup([process(99, 6)]), TODAY);
      expect(recipients()).toEqual(["omar@example.com"]);
    });

    it("sends steps to their assignee, else to that of the process", async () => {
      await sendDueDigests(setup([], [step(6, 1)]), TODAY);
      expect(recipients()).toEqual(["omar@example.com"]);
      expect(mail.sendMail.mock.calls[0]![0].text).toContain(
        '- Step "Restore a file" in the process "Backup check" (IT), due Dec 16, 2026\n  https://tasca.example.com/dashboard/teams/7/processes/98#step-55\n',
      );

      mail.sendMail.mockClear();
      await sendDueDigests(setup([], [step(null, 6)]), TODAY);
      expect(recipients()).toEqual(["omar@example.com"]);

      mail.sendMail.mockClear();
      await sendDueDigests(setup([], [step(null, null)]), TODAY);
      expect(recipients()).toEqual(["owner@example.com"]);
    });

    it("ignores steps that do not apply", async () => {
      const hidden = step(6, null, {
        conditionFieldId: 1,
        conditionValues: ["Laptop"],
      });
      await expect(sendDueDigests(setup([], [hidden]), TODAY)).resolves.toBe(0);
    });

    it("only counts what is beyond the first entries", async () => {
      const many = Array.from({ length: 53 }, (_, i) => process(i + 1, null));
      await sendDueDigests(setup(many), TODAY);
      const { text } = mail.sendMail.mock.calls[0]![0];
      expect(text.match(/^- Prozess/gm)).toHaveLength(50);
      expect(text).toContain("… und 3 weitere Einträge");
    });
  });
});
