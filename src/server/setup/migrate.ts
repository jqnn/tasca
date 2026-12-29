/**
 * Applies the Prisma migrations in `prisma/migrations` at server start,
 * without the Prisma CLI (which is not part of the Docker image).
 *
 * Behaves like `prisma migrate deploy` and keeps its bookkeeping table
 * `_prisma_migrations` compatible, so `prisma migrate` (development) and this
 * runner can be used on the same database:
 * - pending migrations are applied in name order, each statement on its own
 *   (MySQL DDL is not transactional; never drops data on its own)
 * - a migration that failed earlier blocks all further migrations until it is
 *   marked as rolled back (see README, "Upgrading an existing installation")
 * - databases created with `prisma db push` by tasca images before migrations
 *   existed are baselined: `0_init` is marked as applied once
 */
import { PrismaClient } from "@prisma/client";
import { createHash, randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { createDatabaseAdapter } from "~/server/database-adapter";
import {
  classifyDatabase,
  parseBaselineTables,
  returnsRows,
  splitSqlStatements,
} from "./sql";

export const BASELINE_MIGRATION = "0_init";
/** Same advisory lock as `prisma migrate`, so they never run concurrently. */
const LOCK_NAME = "prisma_migrate";
const LOCK_TIMEOUT_SECONDS = 60;

export type Migration = { name: string; sql: string; checksum: string };
type Log = (message: string) => void;

export class MigrationError extends Error {
  override name = "MigrationError";
}

/** `prisma/migrations` next to the server (the Docker image copies it to /app). */
export function defaultMigrationsDir() {
  return path.join(process.cwd(), "prisma", "migrations");
}

/**
 * A client that uses one single connection: `GET_LOCK` belongs to the
 * connection that took it, so every statement must run on that connection.
 */
export function createMigrationClient(databaseUrl = process.env.DATABASE_URL) {
  if (!databaseUrl) throw new MigrationError("DATABASE_URL is not set.");
  return new PrismaClient({
    adapter: createDatabaseAdapter(databaseUrl, { connectionLimit: 1 }),
  });
}

export async function loadMigrations(dir: string): Promise<Migration[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const names = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  const migrations: Migration[] = [];
  for (const name of names) {
    let sql: string;
    try {
      sql = await readFile(path.join(dir, name, "migration.sql"), "utf8");
    } catch {
      continue; // not a migration (e.g. a stray directory)
    }
    // the same checksum Prisma stores: SHA-256 of the file
    const checksum = createHash("sha256").update(sql, "utf8").digest("hex");
    migrations.push({ name, sql, checksum });
  }
  return migrations;
}

type HistoryRow = {
  migration_name: string;
  finished_at: Date | null;
  rolled_back_at: Date | null;
};

/**
 * Applies all pending migrations. Returns the names of the applied ones.
 * Throws a {@link MigrationError} (and changes nothing) if the database is in
 * a state it must not touch.
 */
export async function migrateDatabase(
  prisma: PrismaClient,
  {
    dir = defaultMigrationsDir(),
    log = (message: string) => console.log(`[migrate] ${message}`),
  }: { dir?: string; log?: Log } = {},
): Promise<string[]> {
  const migrations = await loadMigrations(dir);
  if (migrations.length === 0) {
    throw new MigrationError(`No migrations found in ${dir}.`);
  }

  await acquireLock(prisma);
  try {
    const state = await inspectDatabase(prisma, migrations);
    switch (state.kind) {
      case "managed":
      case "empty":
        log(`Database state: ${state.kind}.`);
        break;
      case "baseline":
        log(
          "Database was created with 'prisma db push' (no migration history).",
        );
        break;
      case "incomplete":
        throw new MigrationError(
          "The database has no migration history and does not match the baseline schema. " +
            `Missing tables/columns: ${state.missing.join(", ")}. ` +
            "It was probably created by an older tasca version. See 'Upgrading an existing installation' in the README. Nothing has been changed.",
        );
      case "foreign":
        throw new MigrationError(
          "The database is not empty but contains no tasca tables. Refusing to migrate.",
        );
    }

    await ensureHistoryTable(prisma);

    if (state.kind === "baseline") {
      const baseline = migrations.find((m) => m.name === BASELINE_MIGRATION);
      if (!baseline) {
        throw new MigrationError(
          `Baseline migration '${BASELINE_MIGRATION}' not found.`,
        );
      }
      log(
        `Marking baseline migration '${BASELINE_MIGRATION}' as applied (one-time).`,
      );
      await prisma.$executeRaw`
        INSERT INTO \`_prisma_migrations\`
          (\`id\`, \`checksum\`, \`migration_name\`, \`started_at\`, \`finished_at\`, \`applied_steps_count\`)
        VALUES (${randomUUID()}, ${baseline.checksum}, ${baseline.name}, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3), 0)`;
    }

    const history = await prisma.$queryRaw<HistoryRow[]>`
      SELECT \`migration_name\`, \`finished_at\`, \`rolled_back_at\`
      FROM \`_prisma_migrations\``;

    const failed = history.filter(
      (row) => row.finished_at === null && row.rolled_back_at === null,
    );
    if (failed.length > 0) {
      const names = failed.map((row) => row.migration_name);
      throw new MigrationError(
        `Migration ${names.map((n) => `'${n}'`).join(", ")} failed earlier, no further migrations are applied. ` +
          "Revert its partial changes if there are any, then mark it as rolled back: " +
          `UPDATE \`_prisma_migrations\` SET \`rolled_back_at\` = CURRENT_TIMESTAMP(3) WHERE \`migration_name\` = '${names[0]}' AND \`finished_at\` IS NULL; ` +
          "and restart tasca (see README, 'Upgrading an existing installation').",
      );
    }

    const applied = new Set(
      history
        .filter(
          (row) => row.finished_at !== null && row.rolled_back_at === null,
        )
        .map((row) => row.migration_name),
    );
    const pending = migrations.filter((m) => !applied.has(m.name));
    if (pending.length === 0) {
      log("No pending migrations.");
      return [];
    }

    log(`Applying ${pending.length} migration(s)...`);
    for (const migration of pending) {
      await applyMigration(prisma, migration);
      log(`Applied ${migration.name}.`);
    }
    return pending.map((m) => m.name);
  } finally {
    await releaseLock(prisma);
  }
}

async function acquireLock(prisma: PrismaClient) {
  const [row] = await prisma.$queryRawUnsafe<{ locked: unknown }[]>(
    `SELECT GET_LOCK('${LOCK_NAME}', ${LOCK_TIMEOUT_SECONDS}) AS locked`,
  );
  if (Number(row?.locked) !== 1) {
    throw new MigrationError(
      `Timed out after ${LOCK_TIMEOUT_SECONDS}s waiting for another migration to finish.`,
    );
  }
}

async function releaseLock(prisma: PrismaClient) {
  try {
    await prisma.$queryRawUnsafe(`SELECT RELEASE_LOCK('${LOCK_NAME}')`);
  } catch {
    // released with the connection anyway
  }
}

async function inspectDatabase(prisma: PrismaClient, migrations: Migration[]) {
  const rows = await prisma.$queryRaw<{ t: string; c: string }[]>`
    SELECT TABLE_NAME AS t, COLUMN_NAME AS c
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()`;
  const baselineSql =
    migrations.find((m) => m.name === BASELINE_MIGRATION)?.sql ?? "";
  return classifyDatabase(
    parseBaselineTables(baselineSql),
    rows.map(({ t, c }) => ({ table: String(t), column: String(c) })),
  );
}

/** The table `prisma migrate` creates, with the same definition. */
async function ensureHistoryTable(prisma: PrismaClient) {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS \`_prisma_migrations\` (
      \`id\` VARCHAR(36) PRIMARY KEY NOT NULL,
      \`checksum\` VARCHAR(64) NOT NULL,
      \`finished_at\` DATETIME(3),
      \`migration_name\` VARCHAR(255) NOT NULL,
      \`logs\` TEXT,
      \`rolled_back_at\` DATETIME(3),
      \`started_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      \`applied_steps_count\` INTEGER UNSIGNED NOT NULL DEFAULT 0
    ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
}

async function applyMigration(prisma: PrismaClient, migration: Migration) {
  const id = randomUUID();
  await prisma.$executeRaw`
    INSERT INTO \`_prisma_migrations\`
      (\`id\`, \`checksum\`, \`migration_name\`, \`started_at\`, \`applied_steps_count\`)
    VALUES (${id}, ${migration.checksum}, ${migration.name}, CURRENT_TIMESTAMP(3), 0)`;

  const statements = splitSqlStatements(migration.sql);
  let step = 0;
  // statements that changed something (not counting guard queries)
  let changed = 0;
  try {
    for (const statement of statements) {
      if (returnsRows(statement)) {
        await prisma.$queryRawUnsafe(statement);
      } else {
        await prisma.$executeRawUnsafe(statement);
        changed++;
      }
      step++;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const logs = `Statement ${step + 1} of ${statements.length} failed:\n${statements[step]}\n\n${message}`;
    try {
      await prisma.$executeRaw`
        UPDATE \`_prisma_migrations\` SET \`logs\` = ${logs} WHERE \`id\` = ${id}`;
    } catch {
      // the error below is what matters
    }
    throw new MigrationError(
      `Migration '${migration.name}' failed. ${changed === 0 ? "Nothing was changed." : `${changed} statement(s) were applied before the error.`}\n${logs}\n` +
        "Fix the cause, revert partial changes if there are any, then mark it as rolled back: " +
        `UPDATE \`_prisma_migrations\` SET \`rolled_back_at\` = CURRENT_TIMESTAMP(3) WHERE \`migration_name\` = '${migration.name}' AND \`finished_at\` IS NULL; ` +
        "and restart tasca.",
    );
  }

  await prisma.$executeRaw`
    UPDATE \`_prisma_migrations\`
    SET \`finished_at\` = CURRENT_TIMESTAMP(3), \`applied_steps_count\` = 1
    WHERE \`id\` = ${id}`;
}
