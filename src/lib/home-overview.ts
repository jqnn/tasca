import type { TeamRole } from "@prisma/client";

/** Rows shown per list on the general overview. */
export const HOME_LIST_LIMIT = 5;

export type HomeTeamInput = {
  role: TeamRole;
  team: {
    id: number;
    name: string;
    personal: boolean;
    owner: { displayName: string | null; userName: string } | null;
  };
};

export type HomeTeamSummary = {
  id: number;
  name: string;
  personal: boolean;
  /** The owner's name of a personal team, which has no meaningful name. */
  ownerName: string | null;
  role: TeamRole;
  openProcesses: number;
  openProjects: number;
  myWork: number;
};

/**
 * Joins the caller's memberships with per-team counts. Teams with open work
 * assigned to the caller come first, then the personal team, then by name.
 */
export function summarizeTeams(
  memberships: HomeTeamInput[],
  counts: {
    openProcesses: Map<number, number>;
    openProjects: Map<number, number>;
    myWork: Map<number, number>;
  },
): HomeTeamSummary[] {
  return memberships
    .map(({ role, team }) => ({
      id: team.id,
      name: team.name,
      personal: team.personal,
      ownerName: team.owner
        ? (team.owner.displayName ?? team.owner.userName)
        : null,
      role,
      openProcesses: counts.openProcesses.get(team.id) ?? 0,
      openProjects: counts.openProjects.get(team.id) ?? 0,
      myWork: counts.myWork.get(team.id) ?? 0,
    }))
    .sort(
      (a, b) =>
        Number(b.myWork > 0) - Number(a.myWork > 0) ||
        Number(b.personal) - Number(a.personal) ||
        a.name.localeCompare(b.name),
    );
}

/** Counts how often each key occurs. */
export function countBy<T>(rows: T[], key: (row: T) => number) {
  const counts = new Map<number, number>();
  for (const row of rows) {
    const value = key(row);
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return counts;
}

/** Rows of the caller's work on the overview. */
export const MY_WORK_LIMIT = 8;

type MyStep = {
  dueDate: Date | null;
  instance: {
    id: number;
    assigneeId: number | null;
    dueDate: Date | null;
    createdAt: Date;
  };
};

/**
 * One entry per process with open steps of the caller (`userId`): the first
 * of the given steps, which come most urgent first, and how many `more` there
 * are. If the caller is responsible for the whole process anyway, only when a
 * step is due before it.
 */
export function groupMySteps<S extends MyStep>(steps: S[], userId: number) {
  const groups = new Map<number, { step: S; more: number }>();
  for (const step of steps) {
    const group = groups.get(step.instance.id);
    if (group) group.more += 1;
    else groups.set(step.instance.id, { step, more: 0 });
  }
  return [...groups.values()].filter(({ step }) => {
    if (step.instance.assigneeId !== userId) return true;
    return (
      step.dueDate !== null &&
      (step.instance.dueDate === null || step.dueDate < step.instance.dueDate)
    );
  });
}

type Dated = { dueDate: Date | null; createdAt: Date };

/**
 * Merges assigned processes, steps (see {@link groupMySteps}) and tasks into
 * one list: the soonest due date first, undated work last, then the oldest
 * first. Keeps at most `limit`.
 */
export function mergeMyWork<
  P extends Dated,
  G extends { step: MyStep },
  T extends Dated,
>(
  { processes, steps, tasks }: { processes: P[]; steps: G[]; tasks: T[] },
  limit = MY_WORK_LIMIT,
) {
  const items = [
    ...processes.map((process) => ({ kind: "process" as const, process })),
    ...steps.map((group) => ({ kind: "step" as const, ...group })),
    ...tasks.map((task) => ({ kind: "task" as const, task })),
  ];
  const dates = (item: (typeof items)[number]): Dated => {
    switch (item.kind) {
      case "process":
        return item.process;
      case "step":
        return {
          dueDate: item.step.dueDate,
          createdAt: item.step.instance.createdAt,
        };
      case "task":
        return item.task;
    }
  };
  return items
    .sort((a, b) => {
      const left = dates(a);
      const right = dates(b);
      return (
        (left.dueDate?.getTime() ?? Infinity) -
          (right.dueDate?.getTime() ?? Infinity) ||
        left.createdAt.getTime() - right.createdAt.getTime()
      );
    })
    .slice(0, limit);
}
