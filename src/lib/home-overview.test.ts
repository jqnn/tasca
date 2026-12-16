import { describe, expect, it } from "vitest";
import { countBy, mergeMyWork, summarizeTeams } from "~/lib/home-overview";

const member = (
  id: number,
  name: string,
  personal = false,
  createdBy: { displayName: string | null; userName: string } | null = null,
) => ({ role: "MEMBER" as const, team: { id, name, personal, createdBy } });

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

describe("mergeMyWork", () => {
  const day = (n: number) => new Date(Date.UTC(2026, 0, n));
  const work = (id: number, dueDate: Date | null, createdAt: Date) => ({
    id,
    dueDate,
    createdAt,
  });

  it("orders by due date, undated work last, then oldest first", () => {
    const merged = mergeMyWork(
      [work(1, null, day(1)), work(2, day(20), day(5))],
      [
        work(3, day(10), day(9)),
        work(4, null, day(3)),
        work(5, day(20), day(2)),
      ],
    );
    expect(
      merged.map((item) =>
        item.kind === "process" ? `p${item.process.id}` : `t${item.task.id}`,
      ),
    ).toEqual(["t3", "t5", "p2", "p1", "t4"]);
  });

  it("keeps at most the limit", () => {
    const tasks = [1, 2, 3].map((id) => work(id, day(id), day(1)));
    expect(mergeMyWork([], tasks, 2)).toHaveLength(2);
  });
});
