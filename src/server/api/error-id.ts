import { randomBytes } from "node:crypto";
import type { TRPCError } from "@trpc/server";

const ids = new WeakMap<TRPCError, string>();

/**
 * Short id of an unexpected server error. It is written to the server log and
 * shown to the user, so a report can be matched to its log entry. Expected
 * errors (missing permission, invalid input, …) are not logged and get none.
 */
export function errorIdOf(error: TRPCError): string | null {
  if (error.code !== "INTERNAL_SERVER_ERROR") return null;
  let id = ids.get(error);
  if (!id) {
    id = randomBytes(4).toString("hex").toUpperCase();
    ids.set(error, id);
  }
  return id;
}

/** Logs an unexpected error under the id the user sees. */
export function logServerError(error: TRPCError, path: string | undefined) {
  const id = errorIdOf(error);
  if (id === null) return;
  console.error(`[TRPC] ${id} ${path ?? "<no-path>"} failed:`, error);
}
