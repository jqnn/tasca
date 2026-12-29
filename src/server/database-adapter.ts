/**
 * Connection settings for Prisma's MariaDB/MySQL driver adapter, read from
 * `DATABASE_URL`.
 *
 * Until version 6, Prisma connected with its own engine, which had its own URL
 * parameters and defaults. The driver ignores those parameters, so they are
 * translated here: existing installations keep working with the same URL.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { createConnection, type PoolConfig } from "mariadb";

/** Prisma's default for `connect_timeout`; the driver would give up after 1 s. */
const CONNECT_TIMEOUT_SECONDS = 5;
/** Prisma's default for `pool_timeout`. */
const POOL_TIMEOUT_SECONDS = 10;

function readNumber(params: URLSearchParams, name: string) {
  const value = params.get(name);
  if (value === null || value.trim() === "") return undefined;
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 ? number : undefined;
}

/** Certificate paths are relative to the `prisma` directory, as before. */
function readCertificate(file: string) {
  return readFileSync(path.resolve(process.cwd(), "prisma", file));
}

/**
 * TLS is used as soon as one of the `ssl…` parameters is set. As before, the
 * certificate of the server is only checked with `sslaccept=strict`.
 */
function sslOptions(params: URLSearchParams): PoolConfig["ssl"] {
  const accept = params.get("sslaccept");
  const ca = params.get("sslcert");
  const identity = params.get("sslidentity");
  if (accept === null && ca === null && identity === null) return undefined;
  return {
    rejectUnauthorized: accept === "strict",
    ...(ca ? { ca: readCertificate(ca) } : {}),
    ...(identity
      ? {
          pfx: readCertificate(identity),
          passphrase: params.get("sslpassword") ?? undefined,
        }
      : {}),
  };
}

export function databaseConfig(
  databaseUrl: string,
  overrides: Pick<PoolConfig, "connectionLimit"> = {},
): PoolConfig {
  const url = new URL(databaseUrl);
  const params = url.searchParams;
  const connectTimeout =
    readNumber(params, "connect_timeout") ?? CONNECT_TIMEOUT_SECONDS;
  const poolTimeout =
    readNumber(params, "pool_timeout") ?? POOL_TIMEOUT_SECONDS;
  const connectionLimit =
    overrides.connectionLimit ?? readNumber(params, "connection_limit");
  const socketPath = params.get("socket");
  const ssl = sslOptions(params);

  return {
    host: url.hostname.replace(/^\[|\]$/g, ""),
    port: url.port ? Number(url.port) : 3306,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)),
    connectTimeout: connectTimeout * 1000,
    acquireTimeout: poolTimeout * 1000,
    // connections are opened when they are needed, not all at once
    minimumIdle: 1,
    // MySQL 8 without TLS signs in with a key it hands out on request
    allowPublicKeyRetrieval: true,
    ...(connectionLimit ? { connectionLimit } : {}),
    ...(socketPath ? { socketPath } : {}),
    ...(ssl ? { ssl } : {}),
  };
}

/** Codes of Prisma for the reasons the driver gives by number. */
const CONNECTION_ERROR_CODES: Record<number, string> = {
  1044: "P1010", // no access to this database
  1045: "P1000", // wrong user or password
  1049: "P1003", // no such database
};

/** Prisma's code for a connection that could not be made. */
export function connectionErrorCode(error: unknown): string {
  const errno =
    error instanceof Error && "errno" in error ? Number(error.errno) : NaN;
  return CONNECTION_ERROR_CODES[errno] ?? "P1001";
}

/**
 * Connects once and throws the reason if that is not possible. The pool of the
 * driver keeps trying until its timeout and then only says that it timed out.
 */
export async function checkDatabaseConnection(databaseUrl: string) {
  const connection = await createConnection(databaseConfig(databaseUrl));
  await connection.end();
}

/**
 * Without a URL (`next build` loads the server code, but never connects) the
 * first query fails.
 */
const NO_DATABASE = "mysql://localhost:3306/";

export function createDatabaseAdapter(
  databaseUrl: string = NO_DATABASE,
  overrides?: Pick<PoolConfig, "connectionLimit">,
) {
  const config = databaseConfig(databaseUrl, overrides);
  return new PrismaMariaDb(config, { database: config.database });
}
