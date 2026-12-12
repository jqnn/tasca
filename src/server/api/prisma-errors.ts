import { Prisma } from "@prisma/client";
import { TRPCError } from "@trpc/server";

/** `true` for Prisma unique-constraint violations (P2002). */
export function isUniqueViolation(
  error: unknown,
): error is Prisma.PrismaClientKnownRequestError {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

/**
 * Runs `fn` and maps a unique-constraint violation to a tRPC `CONFLICT`
 * error, so clients do not need a racy "exists" pre-check.
 */
export async function withConflict<T>(
  fn: () => Promise<T>,
  message: string,
): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new TRPCError({ code: "CONFLICT", message, cause: error });
    }
    throw error;
  }
}
