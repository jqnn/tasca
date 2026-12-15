/**
 * First start: the server applies the migrations on start (see
 * `./startup.ts`), then the setup page (`/setup`) creates the first
 * administrator. Demo instances load the demo data on start instead and never
 * need the setup page.
 *
 * Setup counts as done as soon as the database has a schema and at least one
 * user. From then on `/setup` is closed for good.
 */
import "server-only";

import { db } from "~/server/db";
import { hashPassword } from "~/server/auth/password";
import { audit } from "~/server/audit";
import { getSettings } from "~/server/settings";
import { createUserRecord } from "~/server/users";
import { isDemoMode } from "~/server/demo/config";
import { resetDemoData } from "~/server/demo/scheduler";
import type { SetupAdminInput } from "~/lib/validators";
import { ensureLocalAuthMethod } from "./auth-method";
import {
  applyMigrations,
  type DatabaseInspection,
  inspectDatabase,
  withDatabaseLock,
} from "./database";

export type SetupStep =
  | { step: "unreachable"; code: string | null }
  /** The database has tables that tasca did not create. */
  | { step: "foreign" }
  /** tasca tables from an old version without migration history, incomplete. */
  | { step: "incomplete"; missing: string[] }
  /**
   * The schema is missing or incomplete: the migrations on start did not run
   * or failed.
   */
  | {
      step: "database";
      /** Migrations that failed and need manual repair. */
      failed: string[];
    }
  /** Schema is ready; the first administrator is missing. */
  | { step: "admin" }
  /** Demo instance: schema is ready; the demo data is missing. */
  | { step: "demo" }
  | { step: "done" };

const globalForSetup = globalThis as unknown as {
  tascaSetupDone: boolean | undefined;
};

/** A count of 0 also when the table does not exist yet. */
async function countUsers() {
  try {
    return await db.user.count();
  } catch {
    return 0;
  }
}

/** The step derived from the database state; pure for tests. */
export function setupStepOf(
  inspection: DatabaseInspection,
  users: number,
  demo: boolean,
): SetupStep {
  switch (inspection.state) {
    case "unreachable":
      return { step: "unreachable", code: inspection.code };
    case "foreign":
      return { step: "foreign" };
    case "incomplete":
      return { step: "incomplete", missing: inspection.missing };
    case "empty":
      return { step: "database", failed: [] };
    case "baseline":
      // an old instance in use; migrating it is the start's job
      return users > 0 ? { step: "done" } : { step: "database", failed: [] };
    case "managed": {
      // an instance in use: setup stays closed even with pending migrations
      if (users > 0) return { step: "done" };
      const failed = inspection.migrations
        .filter((migration) => migration.state === "failed")
        .map((migration) => migration.name);
      const pending = inspection.migrations.some(
        (migration) => migration.state === "pending",
      );
      if (pending || failed.length > 0) return { step: "database", failed };
      return { step: demo ? "demo" : "admin" };
    }
  }
}

/** Where the first start stands. Once done, it is not checked again. */
export async function getSetupStep(): Promise<SetupStep> {
  if (globalForSetup.tascaSetupDone) return { step: "done" };

  const inspection = await inspectDatabase();
  const users =
    inspection.state === "managed" || inspection.state === "baseline"
      ? await countUsers()
      : 0;
  const step = setupStepOf(inspection, users, isDemoMode());
  if (step.step === "done") globalForSetup.tascaSetupDone = true;
  return step;
}

export async function isSetupComplete() {
  return (await getSetupStep()).step === "done";
}

export class SetupClosedError extends Error {
  constructor() {
    super("The setup is not available in this state.");
    this.name = "SetupClosedError";
  }
}

export type SetupRetryResult = {
  ok: boolean;
  /** The migration error, shown when it failed. */
  output: string;
  step: SetupStep;
};

/**
 * Repeats what the server start does when it did not get through, e.g.
 * because the database came up later: applies pending migrations and, on
 * demo instances, loads the demo data. Only while no user exists.
 */
export async function retrySetup(): Promise<SetupRetryResult> {
  return withDatabaseLock(async () => {
    let step = await getSetupStep();
    if (step.step === "done") throw new SetupClosedError();

    let output = "";
    // failed migrations need manual repair; the runner would refuse
    if (step.step === "database" && step.failed.length === 0) {
      const run = await applyMigrations();
      output = run.output;
      step = await getSetupStep();
      if (!run.ok) return { ok: false, output, step };
    }
    if (step.step === "demo") {
      await resetDemoData();
      step = await getSetupStep();
    }
    return { ok: true, output, step };
  });
}

/**
 * Creates the first administrator, a local account, plus the local auth
 * method. Refuses once any user exists, so it cannot be used to take over
 * an instance that is already set up.
 */
export async function createInitialAdmin(input: SetupAdminInput) {
  return withDatabaseLock(async () => {
    const current = await getSetupStep();
    if (current.step !== "admin") throw new SetupClosedError();

    const password = await hashPassword(input.password);
    const settings = await getSettings(db);
    const user = await db.$transaction(async (tx) => {
      // checked again inside the transaction; the lock covers this process
      if ((await tx.user.count()) > 0) throw new SetupClosedError();

      const local = await ensureLocalAuthMethod(tx);
      return createUserRecord(
        tx,
        {
          userName: input.userName,
          displayName: input.displayName || null,
          email: input.email,
          role: "ADMINISTRATOR",
          authMethodId: local.id,
          password,
        },
        { personalTeam: settings.personalTeamOnCreate },
      );
    });

    globalForSetup.tascaSetupDone = true;
    await audit(db, {
      action: "SETUP_COMPLETED",
      actor: { id: user.id, name: user.userName },
      target: { id: user.id, name: user.userName },
    });
    console.log(`[setup] Created the administrator "${user.userName}".`);
    return { userName: user.userName };
  });
}
