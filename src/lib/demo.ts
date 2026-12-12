import { DEMO_RESTRICTED_MESSAGE } from "~/server/demo/config";

/** True for the tRPC error the server throws for actions disabled in demo mode. */
export function isDemoRestrictedError(error: unknown): boolean {
  return error instanceof Error && error.message === DEMO_RESTRICTED_MESSAGE;
}
