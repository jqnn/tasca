import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { PrismaClient } from "@prisma/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MigrationError, migrateDatabase } from "./migrate";

type History = {
  migration_name: string;
  finished_at: Date | null;
  rolled_back_at: Date | null;
};

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "tasca-migrations-"));
  const write = (name: string, sql: string) => {
    mkdirSync(path.join(dir, name));
    writeFileSync(path.join(dir, name, "migration.sql"), sql);
  };
  write(
    "0_init",
    "-- CreateTable\nCREATE TABLE `User` (\n    `id` INTEGER NOT NULL,\n    `userName` VARCHAR(191) NOT NULL\n) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;\n",
  );
  write(
    "20260101000000_second",
    "SELECT 1 AS guard;\nALTER TABLE `User` ADD COLUMN `a` INTEGER;\nALTER TABLE `User` ADD COLUMN `b` INTEGER;\n",
  );
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

/** A fake client that records the statements of the migrations. */
function fakeClient({
  columns = [] as { t: string; c: string }[],
  history = [] as History[],
  failOn,
}: {
  columns?: { t: string; c: string }[];
  history?: History[];
  failOn?: string;
} = {}) {
  const statements: string[] = [];
  const bookkeeping: { sql: string; values: unknown[] }[] = [];
  const run = (sql: string) => {
    if (failOn && sql.includes(failOn)) throw new Error("boom");
    statements.push(sql);
  };

  const client = {
    $queryRawUnsafe: vi.fn(async (sql: string) => {
      if (sql.includes("GET_LOCK")) return [{ locked: 1n }];
      if (sql.includes("RELEASE_LOCK")) return [];
      run(sql);
      return [];
    }),
    $executeRawUnsafe: vi.fn(async (sql: string) => {
      if (sql.includes("_prisma_migrations")) {
        bookkeeping.push({ sql, values: [] });
        return 0;
      }
      run(sql);
      return 0;
    }),
    $queryRaw: vi.fn(async (strings: TemplateStringsArray) => {
      const sql = strings.join("?");
      if (sql.includes("information_schema")) return columns;
      if (sql.includes("_prisma_migrations")) return history;
      throw new Error(`unexpected query ${sql}`);
    }),
    $executeRaw: vi.fn(
      async (strings: TemplateStringsArray, ...values: unknown[]) => {
        bookkeeping.push({ sql: strings.join("?"), values });
        return 1;
      },
    ),
  };
  return {
    client,
    prisma: client as unknown as PrismaClient,
    statements,
    bookkeeping,
  };
}

const log = () => undefined;

describe("migrateDatabase", () => {
  it("applies every migration to an empty database, in order", async () => {
    const fake = fakeClient();
    const applied = await migrateDatabase(fake.prisma, { dir, log });

    expect(applied).toEqual(["0_init", "20260101000000_second"]);
    expect(fake.statements).toEqual([
      expect.stringMatching(/^CREATE TABLE `User`/),
      "SELECT 1 AS guard",
      "ALTER TABLE `User` ADD COLUMN `a` INTEGER",
      "ALTER TABLE `User` ADD COLUMN `b` INTEGER",
    ]);
    // history table, then started + finished per migration
    const inserts = fake.bookkeeping.filter((b) => b.sql.includes("INSERT"));
    const finished = fake.bookkeeping.filter((b) =>
      b.sql.includes("`finished_at` = CURRENT_TIMESTAMP(3)"),
    );
    expect(inserts.map((b) => b.values[2])).toEqual([
      "0_init",
      "20260101000000_second",
    ]);
    expect(finished).toHaveLength(2);
  });

  it("only applies pending migrations of a managed database", async () => {
    const fake = fakeClient({
      columns: [{ t: "_prisma_migrations", c: "id" }],
      history: [
        {
          migration_name: "0_init",
          finished_at: new Date(),
          rolled_back_at: null,
        },
      ],
    });
    const applied = await migrateDatabase(fake.prisma, { dir, log });

    expect(applied).toEqual(["20260101000000_second"]);
    expect(fake.statements).not.toContainEqual(
      expect.stringMatching(/^CREATE TABLE/),
    );
  });

  it("baselines a database created with db push", async () => {
    const fake = fakeClient({
      columns: [
        { t: "User", c: "id" },
        { t: "User", c: "userName" },
      ],
    });
    // the baseline row is written, the history then reports it as applied
    fake.prisma.$queryRaw = vi.fn(async (strings: TemplateStringsArray) =>
      strings.join("?").includes("information_schema")
        ? [
            { t: "User", c: "id" },
            { t: "User", c: "userName" },
          ]
        : [
            {
              migration_name: "0_init",
              finished_at: new Date(),
              rolled_back_at: null,
            },
          ],
    ) as never;

    const applied = await migrateDatabase(fake.prisma, { dir, log });

    expect(applied).toEqual(["20260101000000_second"]);
    const baseline = fake.bookkeeping.find(
      (b) => b.sql.includes("INSERT") && b.values[2] === "0_init",
    );
    expect(baseline?.sql).toContain("`finished_at`");
  });

  it("refuses a foreign database without changing it", async () => {
    const fake = fakeClient({ columns: [{ t: "wp_posts", c: "ID" }] });
    await expect(migrateDatabase(fake.prisma, { dir, log })).rejects.toThrow(
      MigrationError,
    );
    expect(fake.statements).toEqual([]);
    expect(fake.bookkeeping).toEqual([]);
  });

  it("refuses to continue after a failed migration", async () => {
    const fake = fakeClient({
      columns: [{ t: "_prisma_migrations", c: "id" }],
      history: [
        { migration_name: "0_init", finished_at: null, rolled_back_at: null },
      ],
    });
    await expect(migrateDatabase(fake.prisma, { dir, log })).rejects.toThrow(
      /'0_init' failed earlier/,
    );
    expect(fake.statements).toEqual([]);
  });

  it("re-applies a migration that was marked as rolled back", async () => {
    const fake = fakeClient({
      columns: [{ t: "_prisma_migrations", c: "id" }],
      history: [
        {
          migration_name: "0_init",
          finished_at: new Date(),
          rolled_back_at: null,
        },
        {
          migration_name: "20260101000000_second",
          finished_at: null,
          rolled_back_at: new Date(),
        },
      ],
    });
    expect(await migrateDatabase(fake.prisma, { dir, log })).toEqual([
      "20260101000000_second",
    ]);
  });

  it("records the error of a failing statement and stops", async () => {
    const fake = fakeClient({
      columns: [{ t: "_prisma_migrations", c: "id" }],
      history: [
        {
          migration_name: "0_init",
          finished_at: new Date(),
          rolled_back_at: null,
        },
      ],
      failOn: "ADD COLUMN `b`",
    });

    await expect(migrateDatabase(fake.prisma, { dir, log })).rejects.toThrow(
      /'20260101000000_second' failed\. 1 statement\(s\) were applied/,
    );
    const logs = fake.bookkeeping.find((b) => b.sql.includes("SET `logs`"));
    expect(String(logs?.values[0])).toContain("Statement 3 of 3 failed");
    expect(
      fake.bookkeeping.some((b) => b.sql.includes("`finished_at` = CURRENT")),
    ).toBe(false);
    // the lock is released either way
    expect(fake.client.$queryRawUnsafe).toHaveBeenLastCalledWith(
      expect.stringContaining("RELEASE_LOCK"),
    );
  });
});
