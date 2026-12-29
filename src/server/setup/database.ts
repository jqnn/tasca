/**
 * State of the database schema, for the server start, the setup page and the
 * demo reset. Applying migrations itself lives in `./migrate.ts` (no Prisma
 * CLI involved).
 */
import { Prisma } from "@prisma/client";
import { env } from "~/env";
import {
  checkDatabaseConnection,
  connectionErrorCode,
} from "~/server/database-adapter";
import { db } from "~/server/db";
import {
  BASELINE_MIGRATION,
  createMigrationClient,
  defaultMigrationsDir,
  loadMigrations,
  migrateDatabase,
  type Migration,
} from "./migrate";
import { classifyDatabase, parseBaselineTables } from "./sql";

export type MigrationState = "applied" | "pending" | "failed";
export type MigrationInfo = { name: string; state: MigrationState };

export type DatabaseInspection =
  | {
      state: "unreachable";
      /** Prisma error code such as P1001, if there is one. */
      code: string | null;
    }
  /** No tables at all: a fresh database. */
  | { state: "empty" }
  /** Tables, but none of them belong to tasca. */
  | { state: "foreign" }
  /**
   * tasca tables without migration history (created with `prisma db push`
   * by images before migrations existed); migrating baselines them.
   */
  | { state: "baseline" }
  /** tasca tables without migration history, but some are missing. */
  | { state: "incomplete"; missing: string[] }
  | { state: "managed"; migrations: MigrationInfo[] };

type HistoryRow = {
  migration_name: string;
  finished_at: Date | null;
  rolled_back_at: Date | null;
};

/** Prisma's error code (P1001, …) of a failed query, if it has one. */
export function prismaErrorCode(error: unknown): string | null {
  if (error instanceof Prisma.PrismaClientInitializationError) {
    return error.errorCode ?? null;
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code;
  }
  return null;
}

/**
 * State of every shipped migration, like `prisma migrate deploy` sees it.
 * A rolled-back attempt does not count; the latest attempt decides.
 */
export function migrationStatesOf(
  migrations: Pick<Migration, "name">[],
  rows: HistoryRow[],
): MigrationInfo[] {
  return migrations.map(({ name }) => {
    const attempts = rows.filter(
      (row) => row.migration_name === name && row.rolled_back_at === null,
    );
    if (attempts.some((row) => row.finished_at !== null)) {
      return { name, state: "applied" };
    }
    return { name, state: attempts.length > 0 ? "failed" : "pending" };
  });
}

export async function inspectDatabase(
  options: {
    /** Skips logging a connection error, e.g. while waiting on start. */
    quiet?: boolean;
  } = {},
): Promise<DatabaseInspection> {
  let columns: { t: string; c: string }[];
  try {
    await checkDatabaseConnection(env.DATABASE_URL);
  } catch (error) {
    if (!options.quiet) {
      console.error("[database] The database cannot be reached:", error);
    }
    return { state: "unreachable", code: connectionErrorCode(error) };
  }
  try {
    columns = await db.$queryRaw<{ t: string; c: string }[]>`
      SELECT TABLE_NAME AS t, COLUMN_NAME AS c
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()`;
  } catch (error) {
    if (!options.quiet) {
      console.error("[database] The database cannot be reached:", error);
    }
    return { state: "unreachable", code: prismaErrorCode(error) };
  }

  const migrations = await loadMigrations(defaultMigrationsDir());
  const baseline =
    migrations.find((migration) => migration.name === BASELINE_MIGRATION)
      ?.sql ?? "";
  const classified = classifyDatabase(
    parseBaselineTables(baseline),
    columns.map(({ t, c }) => ({ table: String(t), column: String(c) })),
  );
  if (classified.kind !== "managed") {
    return classified.kind === "incomplete"
      ? { state: "incomplete", missing: classified.missing }
      : { state: classified.kind };
  }

  try {
    const rows = await db.$queryRaw<HistoryRow[]>`
      SELECT migration_name, finished_at, rolled_back_at
      FROM _prisma_migrations`;
    return {
      state: "managed",
      migrations: migrationStatesOf(migrations, rows),
    };
  } catch (error) {
    console.error("[database] Reading the migration history failed:", error);
    return { state: "unreachable", code: prismaErrorCode(error) };
  }
}

/** Whether every shipped migration is applied and none failed. */
export function isSchemaCurrent(inspection: DatabaseInspection): boolean {
  return (
    inspection.state === "managed" &&
    inspection.migrations.every((migration) => migration.state === "applied")
  );
}

export class DatabaseBusyError extends Error {
  constructor() {
    super("Another database operation is running.");
    this.name = "DatabaseBusyError";
  }
}

const globalForDatabase = globalThis as unknown as {
  tascaDatabaseBusy: boolean | undefined;
};

/**
 * Runs one schema or setup operation at a time in this process (the
 * migrations also take a database lock against other instances).
 */
export async function withDatabaseLock<T>(task: () => Promise<T>): Promise<T> {
  if (globalForDatabase.tascaDatabaseBusy) throw new DatabaseBusyError();
  globalForDatabase.tascaDatabaseBusy = true;
  try {
    return await task();
  } finally {
    globalForDatabase.tascaDatabaseBusy = false;
  }
}

export type MigrationRun = {
  ok: boolean;
  applied: string[];
  /** The error, shown on the setup page when the run failed. */
  output: string;
};

/**
 * Applies the pending migrations (see `./migrate.ts`). Never throws.
 * Call it inside {@link withDatabaseLock}.
 */
export async function applyMigrations(): Promise<MigrationRun> {
  let prisma;
  try {
    prisma = createMigrationClient();
    const applied = await migrateDatabase(prisma);
    return { ok: true, applied, output: "" };
  } catch (error) {
    const output = error instanceof Error ? error.message : String(error);
    console.error(`[database] Applying the migrations failed:\n${output}`);
    return { ok: false, applied: [], output };
  } finally {
    await prisma?.$disconnect();
  }
}
