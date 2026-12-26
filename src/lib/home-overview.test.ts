import { describe, expect, it } from "vitest";
import {
  countBy,
  groupMySteps,
  mergeMyWork,
  summarizeTeams,
} from "~/lib/home-overview";

const member = (
  id: number,
  name: string,
  personal = false,
  owner: { displayName: string | null; userName: string } | null = null,
) => ({ role: "MEMBER" as const, team: { id, name, personal, owner } });

describe("countBy", () => {
  it("counts rows per key", () => {
    const counts = countBy([{ t: 1 }, { t: 2 }, { t: 1 }], (row) => row.t);
    expect(counts.get(1)).toBe(2);
    expect(counts.get(2)).toBe(1);
    expect(counts.get(3)).toBeUndefined();
  });
});

describe("summarizeTeams", () => {
  const empty = {
    openProcesses: new Map<number, number>(),
    openProjects: new Map<number, number>(),
    myWork: new Map<number, number>(),
  };

  it("fills in counts and defaults missing ones to zero", () => {
    const [team] = summarizeTeams([member(1, "Ops")], {
      ...empty,
      openProcesses: new Map([[1, 4]]),
    });
    expect(team).toMatchObject({
      id: 1,
      openProcesses: 4,
      openProjects: 0,
      myWork: 0,
    });
  });

  it("puts teams with own tasks first, then the personal team, then by name", () => {
    const teams = summarizeTeams(
      [
        member(1, "Zeta"),
        member(2, "Alpha"),
        member(3, "", true, { displayName: null, userName: "lena" }),
        member(4, "Mike"),
      ],
      { ...empty, myWork: new Map([[4, 2]]) },
    );
    expect(teams.map((team) => team.id)).toEqual([4, 3, 2, 1]);
    expect(teams[1]!.ownerName).toBe("lena");
  });
});

const day = (n: number) => new Date(Date.UTC(2026, 0, n));

/** A step of process `processId`, which nobody or `assigneeId` looks after. */
const step = (
  id: number,
  processId: number,
  dueDate: Date | null,
  process: { assigneeId?: number; dueDate?: Date; createdAt?: Date } = {},
) => ({
  id,
  dueDate,
  instance: {
    id: processId,
    assigneeId: process.assigneeId ?? null,
    dueDate: process.dueDate ?? null,
    createdAt: process.createdAt ?? day(1),
  },
});

describe("groupMySteps", () => {
  const ME = 5;

  it("lists a process once, with its most urgent step", () => {
    const steps = [step(1, 70, day(3)), step(2, 71, null), step(3, 70, null)];
    expect(groupMySteps(steps, ME)).toEqual([
      { step: steps[0], more: 1 },
      { step: steps[1], more: 0 },
    ]);
  });

  it("leaves out processes that are listed as a whole anyway", () => {
    const own = { assigneeId: ME };
    const kept = (steps: ReturnType<typeof step>[]) =>
      groupMySteps(steps, ME).map((group) => group.step.id);

    expect(kept([step(1, 70, null, own)])).toEqual([]);
    expect(kept([step(1, 70, day(9), { ...own, dueDate: day(9) })])).toEqual(
      [],
    );
    // the step is due before its process
    expect(kept([step(1, 70, day(3), { ...own, dueDate: day(9) })])).toEqual([
      1,
    ]);
    expect(kept([step(1, 70, day(3), own)])).toEqual([1]);
  });
});

describe("mergeMyWork", () => {
  const work = (id: number, dueDate: Date | null, createdAt: Date) => ({
    id,
    dueDate,
    createdAt,
  });

  it("orders by due date, undated work last, then oldest first", () => {
    const merged = mergeMyWork({
      processes: [work(1, null, day(1)), work(2, day(20), day(5))],
      steps: [
        { step: step(6, 70, day(15)), more: 2 },
        { step: step(7, 71, null, { createdAt: day(2) }), more: 0 },
      ],
      tasks: [
        work(3, day(10), day(9)),
        work(4, null, day(3)),
        work(5, day(20), day(2)),
      ],
    });
    expect(
      merged.map((item) => {
        if (item.kind === "process") return `p${item.process.id}`;
        if (item.kind === "step") return `s${item.step.id}`;
        return `t${item.task.id}`;
      }),
    ).toEqual(["t3", "s6", "t5", "p2", "p1", "s7", "t4"]);
  });

  it("keeps at most the limit", () => {
    const tasks = [1, 2, 3].map((id) => work(id, day(id), day(1)));
    expect(mergeMyWork({ processes: [], steps: [], tasks }, 2)).toHaveLength(2);
  });
});
