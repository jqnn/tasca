import type { TeamRole } from "@prisma/client";

/** Rows shown per list on the general overview. */
export const HOME_LIST_LIMIT = 5;

export type HomeTeamInput = {
  role: TeamRole;
  team: {
    id: number;
    name: string;
    personal: boolean;
    createdBy: { displayName: string | null; userName: string } | null;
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
  myTasks: number;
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
    myTasks: Map<number, number>;
  },
): HomeTeamSummary[] {
  return memberships
    .map(({ role, team }) => ({
      id: team.id,
      name: team.name,
      personal: team.personal,
      ownerName: team.createdBy
        ? (team.createdBy.displayName ?? team.createdBy.userName)
        : null,
      role,
      openProcesses: counts.openProcesses.get(team.id) ?? 0,
      openProjects: counts.openProjects.get(team.id) ?? 0,
      myTasks: counts.myTasks.get(team.id) ?? 0,
    }))
    .sort(
      (a, b) =>
        Number(b.myTasks > 0) - Number(a.myTasks > 0) ||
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
