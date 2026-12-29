import "server-only";

import type { Prisma } from "@prisma/client";
import { TRPCError } from "@trpc/server";
import type { db as appDb } from "~/server/db";
import { publicUserSelect } from "~/server/api/trpc";
import { actorOf, audit } from "~/server/audit";

/**
 * Loads the owner with a team: its member with the role OWNER. (Whoever
 * created the team may have handed it over since.)
 */
export const teamOwnerInclude = {
  TeamMember: {
    where: { role: "OWNER" },
    select: { user: { select: { ...publicUserSelect, active: true } } },
  },
} satisfies Prisma.TeamInclude;

/** Replaces what {@link teamOwnerInclude} loaded by the owner. */
export function withOwner<T extends { TeamMember: { user: unknown }[] }>(
  team: T,
): Omit<T, "TeamMember"> & {
  owner: T["TeamMember"][number]["user"] | null;
} {
  const { TeamMember, ...rest } = team;
  return { ...rest, owner: TeamMember[0]?.user ?? null };
}

/**
 * Makes an active member the owner of a shared team; the owner so far stays
 * as an administrator. With `fromUserId` only while that user (the caller)
 * still owns the team.
 */
export async function transferTeamOwnership(
  ctx: Parameters<typeof actorOf>[0] & { db: typeof appDb },
  input: { teamId: number; userId: number; fromUserId?: number },
) {
  const { previous, next } = await ctx.db.$transaction(async (tx) => {
    const team = await tx.team.findUnique({
      where: { id: input.teamId },
      select: {
        personal: true,
        TeamMember: {
          where: { OR: [{ role: "OWNER" }, { userId: input.userId }] },
          select: {
            userId: true,
            role: true,
            user: { select: { userName: true, active: true } },
          },
        },
      },
    });
    if (!team) throw new TRPCError({ code: "NOT_FOUND" });
    if (team.personal) {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: "A personal team cannot be handed over.",
      });
    }
    const next = team.TeamMember.find(
      (member) => member.userId === input.userId,
    );
    if (!next?.user.active || next.role === "OWNER") {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "The new owner has to be another active member of the team.",
      });
    }

    // demotes whoever is the owner at this moment, so a second transfer at
    // the same time cannot leave the team with two owners
    const demoted = await tx.teamMember.updateMany({
      where: {
        teamId: input.teamId,
        role: "OWNER",
        ...(input.fromUserId !== undefined && { userId: input.fromUserId }),
      },
      data: { role: "ADMINISTRATOR" },
    });
    if (input.fromUserId !== undefined && demoted.count === 0) {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: "The team already has another owner.",
      });
    }
    const promoted = await tx.teamMember.updateMany({
      where: { teamId: input.teamId, userId: input.userId },
      data: { role: "OWNER" },
    });
    if (promoted.count === 0) {
      // left the team meanwhile; undoes the change above
      throw new TRPCError({ code: "NOT_FOUND" });
    }
    return {
      previous: team.TeamMember.find((member) => member.role === "OWNER"),
      next,
    };
  });

  await audit(ctx.db, {
    action: "TEAM_OWNER_CHANGED",
    actor: actorOf(ctx),
    target: { id: input.userId, name: next.user.userName },
    team: { id: input.teamId },
    ...(previous && {
      details: { from: previous.user.userName, to: next.user.userName },
    }),
  });
}
