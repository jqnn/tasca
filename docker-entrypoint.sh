#!/bin/sh
# Container entrypoint for tasca.
#
# 1. Waits for the database and inspects its state.
# 2. Baselines databases that were created with `prisma db push` (tasca images
#    before migrations existed): marks the `0_init` migration as applied.
# 3. Applies pending migrations with `prisma migrate deploy` (never drops data).
# 4. Seeds the default auth method / admin (and demo) account.
# 5. Starts the given command (default: `node server.js`).
#
# Environment:
#   DATABASE_URL       required
#   DB_WAIT_RETRIES    how often to retry connecting to the database (default 30, 2s apart)
#   SKIP_MIGRATIONS    set to "true" to skip steps 1-3 (e.g. when migrating out of band)
#   SKIP_SEED          set to "true" to skip step 4
set -eu

APP_DIR="${APP_DIR:-/app}"
SCHEMA="$APP_DIR/prisma/schema.prisma"
BASELINE_MIGRATION=0_init
PRISMA_CLI="${PRISMA_CLI:-/opt/prisma-cli/node_modules/prisma/build/index.js}"

log() {
  echo "[entrypoint] $*"
}

prisma() {
  node "$PRISMA_CLI" "$@" --schema "$SCHEMA"
}

# Prints one of:
#   managed           _prisma_migrations exists -> just run migrate deploy
#   empty             no tables at all          -> migrate deploy creates everything
#   baseline          tasca tables from 0_init exist, but no _prisma_migrations
#   incomplete:<list> some tasca tables/columns from 0_init are missing
#   foreign           tables exist, but none of them belong to tasca
# Exits non-zero if the database cannot be reached.
db_state() {
  BASELINE_SQL="$APP_DIR/prisma/migrations/$BASELINE_MIGRATION/migration.sql" \
    node - <<'JS'
const fs = require("node:fs");
const { PrismaClient } = require("@prisma/client");

// Expected tables/columns are read from the frozen baseline migration.
const sql = fs.readFileSync(process.env.BASELINE_SQL, "utf8");
const expected = new Map();
for (const block of sql.split("CREATE TABLE ").slice(1)) {
  const table = /^`([^`]+)`/.exec(block)[1];
  const body = block.slice(0, block.indexOf(") DEFAULT CHARACTER SET"));
  const columns = [...body.matchAll(/^\s+`([^`]+)` /gm)].map((m) => m[1]);
  expected.set(table.toLowerCase(), { table, columns });
}

const prisma = new PrismaClient();
(async () => {
  const rows = await prisma.$queryRawUnsafe(
    "SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()",
  );
  // Table names may be lower-cased (lower_case_table_names=1), compare case-insensitively.
  const actual = new Map();
  for (const { t, c } of rows) {
    const key = String(t).toLowerCase();
    if (!actual.has(key)) actual.set(key, new Set());
    actual.get(key).add(String(c).toLowerCase());
  }

  if (actual.has("_prisma_migrations")) return "managed";
  if (actual.size === 0) return "empty";

  const missing = [];
  let present = 0;
  for (const [key, { table, columns }] of expected) {
    const cols = actual.get(key);
    if (!cols) {
      missing.push(table);
      continue;
    }
    present++;
    for (const column of columns) {
      if (!cols.has(column.toLowerCase())) missing.push(`${table}.${column}`);
    }
  }
  if (present === 0) return "foreign";
  if (missing.length > 0) return `incomplete:${missing.join(",")}`;
  return "baseline";
})()
  .then((state) => {
    process.stdout.write(state);
  })
  .catch((error) => {
    console.error(String(error?.message ?? error));
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
JS
}

run_migrations() {
  retries="${DB_WAIT_RETRIES:-30}"
  attempt=1
  while ! state="$(db_state)"; do
    if [ "$attempt" -ge "$retries" ]; then
      log "Database not reachable after $attempt attempts, giving up."
      exit 1
    fi
    log "Database not reachable yet (attempt $attempt/$retries), retrying in 2s..."
    attempt=$((attempt + 1))
    sleep 2
  done

  case "$state" in
    managed | empty)
      log "Database state: $state."
      ;;
    baseline)
      log "Database was created with 'prisma db push' (no migration history)."
      log "Marking baseline migration '$BASELINE_MIGRATION' as applied (one-time)."
      prisma migrate resolve --applied "$BASELINE_MIGRATION"
      ;;
    incomplete:*)
      log "ERROR: The database has no migration history and does not match the baseline schema."
      log "Missing tables/columns: ${state#incomplete:}"
      log "It was probably created by an older tasca version. See 'Upgrading an existing"
      log "installation' in the README. Nothing has been changed."
      exit 1
      ;;
    foreign)
      log "ERROR: The database is not empty but contains no tasca tables. Refusing to migrate."
      exit 1
      ;;
    *)
      log "ERROR: Unexpected database state '$state'."
      exit 1
      ;;
  esac

  log "Applying pending migrations..."
  prisma migrate deploy

  if [ "$state" = "baseline" ]; then
    # Informational only: report differences between the baselined database
    # and the current schema (e.g. manual changes made in the past).
    if ! drift="$(node "$PRISMA_CLI" migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel "$SCHEMA" --script --exit-code 2>&1)"; then
      log "WARNING: The database differs from prisma/schema.prisma after baselining:"
      echo "$drift"
    fi
  fi
}

cd "$APP_DIR"

if [ "${SKIP_MIGRATIONS:-false}" = "true" ]; then
  log "SKIP_MIGRATIONS=true, not touching the database schema."
else
  run_migrations
fi

if [ "${SKIP_SEED:-false}" = "true" ]; then
  log "SKIP_SEED=true, skipping seed."
else
  log "Seeding database..."
  node "$APP_DIR/dist/seed.mjs"
fi

exec "$@"
