/**
 * Pure helpers of the migration runner (see `./migrate.ts`), kept separate so
 * they can be unit tested without a database.
 */

/**
 * Splits a MySQL script into single statements. Comments (`-- `, `#`,
 * `/* *\/`) are removed; `;` inside quoted strings and identifiers is kept.
 * Prisma migrations contain no `DELIMITER` blocks (procedures/triggers).
 */
export function splitSqlStatements(script: string): string[] {
  const statements: string[] = [];
  let current = "";
  let i = 0;

  const flush = () => {
    const statement = current.trim();
    if (statement) statements.push(statement);
    current = "";
  };

  while (i < script.length) {
    const char = script[i]!;
    const next = script[i + 1];

    // quoted string or identifier: copy verbatim up to the closing quote
    if (char === "'" || char === '"' || char === "`") {
      let j = i + 1;
      while (j < script.length) {
        if (script[j] === "\\" && char !== "`") {
          j += 2;
          continue;
        }
        if (script[j] === char) {
          // a doubled quote is an escaped quote
          if (script[j + 1] === char) {
            j += 2;
            continue;
          }
          break;
        }
        j++;
      }
      current += script.slice(i, j + 1);
      i = j + 1;
      continue;
    }

    // `-- ` comment (MySQL needs whitespace after the dashes) or `#` comment
    if (
      (char === "-" && next === "-" && /\s/.test(script[i + 2] ?? "\n")) ||
      char === "#"
    ) {
      const end = script.indexOf("\n", i);
      i = end === -1 ? script.length : end;
      current += " ";
      continue;
    }

    if (char === "/" && next === "*") {
      const end = script.indexOf("*/", i + 2);
      i = end === -1 ? script.length : end + 2;
      current += " ";
      continue;
    }

    if (char === ";") {
      flush();
      i++;
      continue;
    }

    current += char;
    i++;
  }

  flush();
  return statements;
}

/** Whether a statement returns rows (must be run as a query, not a command). */
export function returnsRows(statement: string): boolean {
  return /^\(*\s*(select|show|with)\b/i.test(statement);
}

export type BaselineTable = { table: string; columns: string[] };

/** Tables and columns created by the frozen baseline migration (`0_init`). */
export function parseBaselineTables(sql: string): BaselineTable[] {
  const tables: BaselineTable[] = [];
  for (const block of sql.split("CREATE TABLE ").slice(1)) {
    const table = /^`([^`]+)`/.exec(block)?.[1];
    if (!table) continue;
    const end = block.indexOf(") DEFAULT CHARACTER SET");
    const body = end === -1 ? block : block.slice(0, end);
    const columns = [...body.matchAll(/^\s+`([^`]+)` /gm)].map((m) => m[1]!);
    tables.push({ table, columns });
  }
  return tables;
}

/**
 * State of the database before migrating:
 * - `managed`: `_prisma_migrations` exists, just apply pending migrations
 * - `empty`: no tables at all, the migrations create everything
 * - `baseline`: the tasca tables of `0_init` exist, but no migration history
 *   (created with `prisma db push` by tasca images before migrations existed)
 * - `incomplete`: some tables/columns of `0_init` are missing
 * - `foreign`: tables exist, but none of them belong to tasca
 */
export type DatabaseState =
  | { kind: "managed" }
  | { kind: "empty" }
  | { kind: "baseline" }
  | { kind: "incomplete"; missing: string[] }
  | { kind: "foreign" };

/**
 * Classifies the database from its `information_schema.COLUMNS` rows. Table
 * names may be lower-cased (`lower_case_table_names=1`), so names are
 * compared case-insensitively.
 */
export function classifyDatabase(
  baseline: BaselineTable[],
  rows: { table: string; column: string }[],
): DatabaseState {
  const actual = new Map<string, Set<string>>();
  for (const { table, column } of rows) {
    const key = table.toLowerCase();
    if (!actual.has(key)) actual.set(key, new Set());
    actual.get(key)!.add(column.toLowerCase());
  }

  if (actual.has("_prisma_migrations")) return { kind: "managed" };
  if (actual.size === 0) return { kind: "empty" };

  const missing: string[] = [];
  let present = 0;
  for (const { table, columns } of baseline) {
    const existing = actual.get(table.toLowerCase());
    if (!existing) {
      missing.push(table);
      continue;
    }
    present++;
    for (const column of columns) {
      if (!existing.has(column.toLowerCase())) {
        missing.push(`${table}.${column}`);
      }
    }
  }

  if (present === 0) return { kind: "foreign" };
  if (missing.length > 0) return { kind: "incomplete", missing };
  return { kind: "baseline" };
}
