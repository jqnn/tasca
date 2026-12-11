import "server-only";

import { TRPCError } from "@trpc/server";
import { cache } from "react";
import { auth } from "~/server/auth";
import { api } from "~/trpc/server";

/**
 * Parses a dynamic route segment into a positive integer id.
 * Returns `null` for anything that is not a canonical positive integer
 * (e.g. "abc", "1.5", "-3", "0012").
 */
export function parseRouteId(value: string): number | null {
  if (!/^[1-9]\d{0,9}$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

/**
 * Resolves a tRPC caller promise, mapping "the caller may not see this"
 * errors to `null` so pages can respond with `notFound()` instead of
 * leaking the existence of a resource through an error page.
 */
export async function orNull<T>(promise: Promise<T>): Promise<T | null> {
  try {
    return await promise;
  } catch (error) {
    if (
      error instanceof TRPCError &&
      ["NOT_FOUND", "FORBIDDEN", "UNAUTHORIZED", "BAD_REQUEST"].includes(
        error.code,
      )
    ) {
      return null;
    }
    throw error;
  }
}

/**
 * Loads a team together with the caller's role in it. Wrapped in `cache` so
 * the team layout and nested guard layouts share one lookup per request.
 * Returns `null` when the team does not exist or the caller is not a member.
 */
export const getTeamAccess = cache(async (teamId: number) => {
  const session = await auth();
  if (!session) return null;

  const [team, role] = await Promise.all([
    orNull(api.team.find({ id: teamId })),
    orNull(
      api.teamMember.getRole({
        userId: Number(session.user.id),
        teamId,
      }),
    ),
  ]);

  if (!team || !role) return null;
  return { team, role };
});
