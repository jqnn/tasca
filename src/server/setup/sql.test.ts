import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  classifyDatabase,
  parseBaselineTables,
  returnsRows,
  splitSqlStatements,
} from "./sql";

const migrationsDir = path.join(process.cwd(), "prisma", "migrations");

describe("splitSqlStatements", () => {
  it("splits on semicolons and drops comments", () => {
    expect(
      splitSqlStatements(`
        -- a comment; with a semicolon
        CREATE TABLE \`A\` (\`id\` INTEGER); # trailing comment
        /* block; comment */
        ALTER TABLE \`A\` ADD COLUMN \`b\` INTEGER;
      `),
    ).toEqual([
      "CREATE TABLE `A` (`id` INTEGER)",
      "ALTER TABLE `A` ADD COLUMN `b` INTEGER",
    ]);
  });

  it("keeps semicolons and comment markers inside quotes", () => {
    expect(
      splitSqlStatements(
        "INSERT INTO `t;x` VALUES ('a;b', 'it''s -- no comment', \"q\\\"; #\");",
      ),
    ).toEqual([
      "INSERT INTO `t;x` VALUES ('a;b', 'it''s -- no comment', \"q\\\"; #\")",
    ]);
  });

  it("handles a last statement without semicolon and empty scripts", () => {
    expect(splitSqlStatements("SELECT 1;\nSELECT 2")).toEqual([
      "SELECT 1",
      "SELECT 2",
    ]);
    expect(splitSqlStatements("-- only a comment\n")).toEqual([]);
  });

  it("splits every shipped migration into non-empty statements", () => {
    for (const name of readdirSync(migrationsDir)) {
      const file = path.join(migrationsDir, name, "migration.sql");
      let sql: string;
      try {
        sql = readFileSync(file, "utf8");
      } catch {
        continue;
      }
      const statements = splitSqlStatements(sql);
      expect(statements.length, name).toBeGreaterThan(0);
      for (const statement of statements) {
        expect(statement, name).toMatch(
          /^(CREATE|ALTER|DROP|INSERT|UPDATE|DELETE|SELECT|RENAME)\b/i,
        );
        expect(statement, name).not.toMatch(/^\s*--/m);
      }
    }
  });
});

describe("returnsRows", () => {
  it("detects queries", () => {
    expect(returnsRows("SELECT (SELECT 1) AS x")).toBe(true);
    expect(returnsRows("(select 1)")).toBe(true);
    expect(returnsRows("INSERT INTO t SELECT 1")).toBe(false);
    expect(returnsRows("UPDATE t SET a = 1")).toBe(false);
  });
});

describe("classifyDatabase", () => {
  const baseline = parseBaselineTables(
    readFileSync(path.join(migrationsDir, "0_init", "migration.sql"), "utf8"),
  );
  const baselineRows = baseline.flatMap(({ table, columns }) =>
    columns.map((column) => ({ table, column })),
  );

  it("parses the tables of the baseline migration", () => {
    const user = baseline.find((t) => t.table === "User");
    expect(user?.columns).toContain("userName");
    expect(baseline.length).toBeGreaterThan(5);
  });

  it("recognises every state", () => {
    expect(classifyDatabase(baseline, [])).toEqual({ kind: "empty" });
    expect(
      classifyDatabase(baseline, [
        ...baselineRows,
        { table: "_prisma_migrations", column: "id" },
      ]),
    ).toEqual({ kind: "managed" });
    expect(classifyDatabase(baseline, baselineRows)).toEqual({
      kind: "baseline",
    });
    // lower_case_table_names=1
    expect(
      classifyDatabase(
        baseline,
        baselineRows.map((row) => ({ ...row, table: row.table.toLowerCase() })),
      ),
    ).toEqual({ kind: "baseline" });
    expect(
      classifyDatabase(baseline, [{ table: "wp_posts", column: "ID" }]),
    ).toEqual({ kind: "foreign" });

    const withoutUserName = baselineRows.filter(
      (row) => !(row.table === "User" && row.column === "userName"),
    );
    expect(classifyDatabase(baseline, withoutUserName)).toEqual({
      kind: "incomplete",
      missing: ["User.userName"],
    });
  });
});
