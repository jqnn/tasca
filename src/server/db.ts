import { type Prisma, PrismaClient } from "@prisma/client";

import { env } from "~/env";
import { createDatabaseAdapter } from "~/server/database-adapter";

/**
 * Secrets are never returned unless a query explicitly opts in with `omit: { password: false }`.
 * Must be a hoisted `as const` object so the omission is reflected in the result types.
 */
const globalOmit = {
  user: { password: true },
  authMethod: { password: true },
} as const satisfies Prisma.GlobalOmitConfig;

const createPrismaClient = () =>
  new PrismaClient({
    adapter: createDatabaseAdapter(env.DATABASE_URL),
    omit: globalOmit,
    log:
      env.NODE_ENV === "development" ? ["query", "error", "warn"] : ["error"],
  });

const globalForPrisma = globalThis as unknown as {
  prisma: ReturnType<typeof createPrismaClient> | undefined;
};

export const db = globalForPrisma.prisma ?? createPrismaClient();

if (env.NODE_ENV !== "production") globalForPrisma.prisma = db;
