import type { Prisma, Role } from "@prisma/client";
import { isUniqueViolation } from "~/server/api/prisma-errors";
import type { db as appDb } from "~/server/db";

/** The app's client or one of its transactions. */
type UserDb = Pick<typeof appDb, "user">;

export type NewUser = {
  userName: string;
  displayName: string | null;
  role: Role;
  authMethodId: number;
  /** Argon2 hash for local accounts; null for directory accounts. */
  password: string | null;
  /** Lower-case email address, see `availableEmail`. */
  email?: string | null;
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

/**
 * `email`, or null if another user already has it: addresses are unique, and
 * a directory may list one address on several accounts.
 */
export async function availableEmail(
  db: UserDb,
  email: string | null,
  exceptUserId?: number,
): Promise<string | null> {
  if (!email) return null;
  const owner = await db.user.findFirst({
    where: { email, ...(exceptUserId ? { NOT: { id: exceptUserId } } : {}) },
    select: { id: true },
  });
  if (!owner) return email;
  console.warn(
    `[directory] Email address already used by user ${owner.id}; not assigned${exceptUserId ? ` to user ${exceptUserId}` : ""}.`,
  );
  return null;
}

/**
 * Brings a directory user's email address in line with the directory: sets,
 * changes or (if the directory has none) removes it. Keeps the old address
 * when another user already has the new one. Returns whether it changed.
 */
export async function syncDirectoryEmail(
  db: UserDb,
  user: { id: number; email: string | null },
  email: string | null,
): Promise<boolean> {
  if (user.email === email) return false;
  if (email && (await availableEmail(db, email, user.id)) === null) {
    return false;
  }
  try {
    await db.user.update({ where: { id: user.id }, data: { email } });
    return true;
  } catch (error) {
    // taken in the meantime
    if (isUniqueViolation(error)) return false;
    throw error;
  }
}
