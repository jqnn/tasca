import type { RouterOutputs } from "~/trpc/react";

export type ProjectData = NonNullable<RouterOutputs["teamProjects"]["find"]>;
export type ProjectTaskRow = ProjectData["ProjectTask"][number];
export type ProjectStatusRow = ProjectData["ProjectStatus"][number];
export type Members = RouterOutputs["teamMember"]["findAll"];

/** Display name of a user (display name, else user name). */
export function nameOf(user: { displayName: string | null; userName: string }) {
  return user.displayName ?? user.userName;
}
