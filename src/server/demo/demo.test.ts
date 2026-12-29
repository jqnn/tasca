import { describe, expect, it, vi } from "vitest";
import { nextDemoResetAt, parseDemoConfig } from "./config";
import {
  DEMO_PERSONAL_PROCESSES,
  DEMO_PERSONAL_TEMPLATES,
  DEMO_TEAMS,
  DEMO_USERS,
  type DemoProcess,
  type DemoTemplate,
} from "./data";
import { createDemoSignature } from "./signature";
import { signatureDataUrl } from "~/lib/validators";

describe("parseDemoConfig", () => {
  it("is disabled unless DEMO is exactly true", () => {
    expect(parseDemoConfig({})).toEqual({ enabled: false });
    expect(parseDemoConfig({ DEMO: "1" })).toEqual({ enabled: false });
  });

  it("offers only accounts that have a password", () => {
    const config = parseDemoConfig({ DEMO: "true", DEMO_PASSWORD: "demo" });
    expect(config).toMatchObject({
      enabled: true,
      accounts: [{ userName: "demo", password: "demo" }],
    });
  });

  it("parses the reset interval and falls back to the default", () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const interval = (value?: string) => {
      const config = parseDemoConfig({
        DEMO: "true",
        DEMO_RESET_INTERVAL: value,
      });
      return config.enabled ? config.resetIntervalMinutes : null;
    };
    expect(interval()).toBe(60);
    expect(interval("")).toBe(60);
    expect(interval("15")).toBe(15);
    expect(interval("0")).toBe(0);
    expect(interval("-5")).toBe(60);
    expect(interval("abc")).toBe(60);
    expect(interval("999999")).toBe(7 * 24 * 60);
  });

  it("accepts full locales and language codes", () => {
    const locale = (value?: string) => {
      const config = parseDemoConfig({ DEMO: "true", DEMO_LOCALE: value });
      return config.enabled ? config.locale : null;
    };
    expect(locale()).toBe("en-US");
    expect(locale("de")).toBe("de-DE");
    expect(locale("de-de")).toBe("de-DE");
    expect(locale("fr")).toBe("en-US");
  });
});

describe("nextDemoResetAt", () => {
  it("aligns resets to the wall clock", () => {
    const hour = 60 * 60_000;
    expect(nextDemoResetAt(60, 5 * hour)).toBe(6 * hour);
    expect(nextDemoResetAt(60, 5 * hour + 1)).toBe(6 * hour);
    expect(nextDemoResetAt(30, 5 * hour + 31 * 60_000)).toBe(6 * hour);
  });
});

describe("demo data", () => {
  const users = new Set(DEMO_USERS.map((user) => user.key));

  const checkProcesses = (
    templates: readonly DemoTemplate[],
    processes: readonly DemoProcess[],
    members: readonly string[],
  ) => {
    for (const { fields, tasks, schedules = [] } of templates) {
      for (const { assignee } of [...tasks, ...schedules]) {
        if (assignee) expect(members).toContain(assignee);
      }
      for (const schedule of schedules) {
        expect(schedule.values).toHaveLength(fields.length);
        // otherwise its next process would start right after the reset
        expect(schedule.lastRunDaysAgo).toBeLessThanOrEqual(27);
      }
    }
    for (const process of processes) {
      const template = templates.find((t) => t.key === process.template);
      expect(template, process.template).toBeDefined();
      expect(process.values).toHaveLength(template!.fields.length);
      expect(process.done).toBeLessThanOrEqual(template!.tasks.length);
      expect(users.has(process.createdBy)).toBe(true);
      if (process.assignee) expect(members).toContain(process.assignee);
      if (process.schedule !== undefined) {
        const schedule = template!.schedules?.[process.schedule];
        expect(schedule?.lastRunDaysAgo).toBe(process.startedDaysAgo);
      }

      const closed = process.closedDaysAgo ?? process.cancelled?.daysAgo;
      if (closed !== undefined) {
        expect(closed).toBeLessThanOrEqual(process.startedDaysAgo);
      }
      // completed processes must satisfy the same rules as in the app
      if (process.closedDaysAgo !== undefined) {
        expect(process.cancelled).toBeUndefined();
        expect(process.done).toBe(template!.tasks.length);
        template!.fields.forEach((field, index) => {
          if (!field.optional) expect(process.values[index]).not.toBe("");
        });
        expect(process.signedBy !== undefined).toBe(
          template!.needsSignature === true,
        );
      }
    }
  };

  it("has unique user names", () => {
    const names = DEMO_USERS.map((user) => user.userName);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toEqual(expect.arrayContaining(["admin", "demo"]));
  });

  it("references existing templates and users", () => {
    checkProcesses(DEMO_PERSONAL_TEMPLATES, DEMO_PERSONAL_PROCESSES, ["demo"]);

    for (const team of DEMO_TEAMS) {
      const members = [team.owner, ...team.members.map((m) => m.user)];
      checkProcesses(team.templates ?? [], team.processes ?? [], members);

      expect(new Set(members).size).toBe(members.length);
      for (const invite of team.invites ?? []) {
        expect(members).not.toContain(invite);
      }

      for (const project of team.projects ?? []) {
        if (project.completed) {
          expect(project.tasks.every((task) => task.done)).toBe(true);
        }
        for (const task of project.tasks) {
          if (task.editor) expect(members).toContain(task.editor);
        }
      }
    }
  });
});

describe("createDemoSignature", () => {
  it("is a PNG data URL the signature validator accepts", () => {
    const signature = createDemoSignature();
    expect(signatureDataUrl.safeParse(signature).success).toBe(true);

    const png = Buffer.from(signature.split(",")[1]!, "base64");
    expect(png.subarray(1, 4).toString("ascii")).toBe("PNG");
    expect(png.readUInt32BE(16)).toBe(560); // width
    expect(png.readUInt32BE(20)).toBe(176); // height
  });
});
