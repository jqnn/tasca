import type { Prisma, Role } from "@prisma/client";

export type NewUser = {
  userName: string;
  displayName: string | null;
  role: Role;
  authMethodId: number;
  /** Argon2 hash for local accounts; null for directory accounts. */
  password: string | null;
};

/**
 * Creates a user and, if `personalTeam` is set, their personal team. Call it
 * inside a transaction so both are created or neither.
 */
export async function createUserRecord(
  tx: Prisma.TransactionClient,
  data: NewUser,
  { personalTeam }: { personalTeam: boolean },
) {
  const user = await tx.user.create({ data });

  if (personalTeam) {
    const team = await tx.team.create({
      data: {
        name: data.userName,
        createdById: user.id,
        personal: true,
      },
    });

    await tx.teamMember.create({
      data: {
        userId: user.id,
        teamId: team.id,
        role: "OWNER",
      },
    });
  }

  return user;
}
