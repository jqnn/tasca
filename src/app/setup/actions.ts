"use server";

import { setupAdminInput } from "~/lib/validators";
import { DatabaseBusyError } from "~/server/setup/database";
import {
  createInitialAdmin,
  retrySetup,
  SetupClosedError,
  type SetupStep,
} from "~/server/setup";

/*
 * Server actions of the setup page. They run before any user exists, so
 * they are public: every action checks the setup state itself and refuses
 * once the instance is set up (see `~/server/setup`).
 */

export type SetupError =
  /** The instance is already set up, or not in this step. */
  | "closed"
  /** Another setup action is running. */
  | "busy"
  /** Applying the migrations failed; see `output`. */
  | "failed"
  | "invalid"
  | "unknown";

export type SetupActionResult =
  | { ok: true; step: SetupStep }
  | { ok: false; error: SetupError; output?: string };

function failure(error: unknown): SetupActionResult {
  if (error instanceof SetupClosedError) return { ok: false, error: "closed" };
  if (error instanceof DatabaseBusyError) return { ok: false, error: "busy" };
  console.error("[setup] Setup action failed:", error);
  return { ok: false, error: "unknown" };
}

/**
 * Retries what the server start could not finish: applying the migrations
 * and, on demo instances, loading the demo data.
 */
export async function retrySetupAction(): Promise<SetupActionResult> {
  try {
    const result = await retrySetup();
    if (!result.ok) {
      return { ok: false, error: "failed", output: result.output };
    }
    return { ok: true, step: result.step };
  } catch (error) {
    return failure(error);
  }
}

/** Creates the first administrator. */
export async function setupAdminAction(
  input: unknown,
): Promise<SetupActionResult> {
  const parsed = setupAdminInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };

  try {
    await createInitialAdmin(parsed.data);
    return { ok: true, step: { step: "done" } };
  } catch (error) {
    return failure(error);
  }
}
