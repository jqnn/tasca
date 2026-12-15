import type { Prisma } from "@prisma/client";

/** Description of the built-in auth method for local (password) accounts. */
export const LOCAL_AUTH_METHOD_DESCRIPTION = "local";

/** Returns the built-in local auth method, creating it if it is missing. */
export async function ensureLocalAuthMethod(
  db: Pick<Prisma.TransactionClient, "authMethod">,
) {
  const existing = await db.authMethod.findFirst({
    where: { description: LOCAL_AUTH_METHOD_DESCRIPTION },
    select: { id: true },
  });
  if (existing) return existing;

  console.log("[setup] Creating the local auth method.");
  return db.authMethod.create({
    data: { description: LOCAL_AUTH_METHOD_DESCRIPTION, type: "LOCAL" },
    select: { id: true },
  });
}
