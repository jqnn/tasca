import {
  applyMigrations,
  type DatabaseInspection,
  inspectDatabase,
  withDatabaseLock,
} from "./database";

const DEFAULT_RETRIES = 30;
const RETRY_DELAY_MS = 2_000;

function waitRetries() {
  const value = Number(process.env.DB_WAIT_RETRIES);
  return Number.isInteger(value) && value > 0 ? value : DEFAULT_RETRIES;
}

/** Inspects the database, waiting for it to come up if needed. */
async function waitForDatabase(): Promise<DatabaseInspection> {
  const retries = waitRetries();
  for (let attempt = 1; ; attempt++) {
    const last = attempt >= retries;
    const inspection = await inspectDatabase({ quiet: !last });
    if (inspection.state !== "unreachable" || last) return inspection;
    console.log(
      `[database] Database not reachable yet (attempt ${attempt}/${retries}), retrying in ${RETRY_DELAY_MS / 1000}s...`,
    );
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
  }
}

/**
 * Runs at server start: waits for the database and applies pending
 * migrations (never drops data, needs no Prisma CLI). Never throws; when
 * something is wrong, the setup page shows it and offers to try again.
 *
 * Environment:
 *   SKIP_MIGRATIONS  "true" to leave the schema alone (apply them with
 *                    `prisma migrate deploy` or on the setup page)
 *   DB_WAIT_RETRIES  how often to try reaching the database (default 30,
 *                    2s apart)
 */
export async function prepareDatabase() {
  try {
    const inspection = await waitForDatabase();

    switch (inspection.state) {
      case "unreachable":
        console.error(
          `[database] The database cannot be reached${inspection.code ? ` (${inspection.code})` : ""}. Check DATABASE_URL.`,
        );
        return;
      case "foreign":
        console.error(
          "[database] The database has tables but none of them belong to tasca. Refusing to migrate; use an empty database.",
        );
        return;
      case "incomplete":
        console.error(
          `[database] The database has no migration history and does not match the baseline schema (missing: ${inspection.missing.join(", ")}). It was probably created by an older tasca version, see 'Upgrading an existing installation' in the README. Nothing has been changed.`,
        );
        return;
      case "managed": {
        const failed = inspection.migrations.filter(
          (migration) => migration.state === "failed",
        );
        if (failed.length > 0) {
          console.error(
            `[database] ${failed.length} migration(s) failed earlier and need manual repair (see README): ${failed.map((migration) => migration.name).join(", ")}`,
          );
          return;
        }
        if (inspection.migrations.every((m) => m.state === "applied")) {
          console.log("[database] Schema is up to date.");
          return;
        }
        break;
      }
    }

    if (process.env.SKIP_MIGRATIONS === "true") {
      console.warn(
        "[database] SKIP_MIGRATIONS=true: migrations are pending. Apply them with `prisma migrate deploy`.",
      );
      return;
    }

    await withDatabaseLock(applyMigrations);
  } catch (error) {
    console.error("[database] Preparing the database failed:", error);
  }
}
