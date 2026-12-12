import { INT_MAX } from "./limits";

/**
 * Parses a dynamic route segment (e.g. `[id]`, `[pid]`) into a database id.
 * Returns `null` for anything that is not a canonical positive integer that
 * fits into a MySQL `INT`, so callers can respond with `notFound()` instead of
 * passing `NaN` to Prisma.
 */
export function parseRouteId(value: string): number | null {
  if (!/^[1-9]\d{0,9}$/.test(value)) return null;
  const parsed = Number(value);
  return parsed <= INT_MAX ? parsed : null;
}
