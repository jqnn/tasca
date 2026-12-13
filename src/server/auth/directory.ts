import "server-only";

import type { AuthMethod } from "@prisma/client";
import { Client } from "ldapts";
import { isIP } from "node:net";
import type { ConnectionOptions } from "node:tls";
import { email as emailSchema } from "~/lib/validators";

/** Login against an LDAP server or Active Directory (LDAP protocol). */

const CONNECT_TIMEOUT_MS = 3_000;
const OPERATION_TIMEOUT_MS = 5_000;
const DEFAULT_LDAP_PORT = 389;
const DEFAULT_LDAPS_PORT = 636;
const DEFAULT_UID_ATTRIBUTE = "uid";
const AD_UID_ATTRIBUTE = "sAMAccountName";
const ATTRIBUTE_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9-]*$/;

export type DirectoryAuthMethod = Pick<
  AuthMethod,
  | "type"
  | "controllers"
  | "baseDN"
  | "securityType"
  | "port"
  | "userName"
  | "password"
  | "uidAttribute"
  | "accountSuffix"
>;

export type DirectoryEndpoint = {
  url: string;
  host: string;
  startTLS: boolean;
};

/** Escapes a value for use inside an LDAP search filter (RFC 4515). */
export function escapeLDAPSearchFilter(value: string): string {
  return value
    .replace(/\\/g, "\\5c")
    .replace(/\*/g, "\\2a")
    .replace(/\(/g, "\\28")
    .replace(/\)/g, "\\29")
    .replace(/\0/g, "\\00");
}

function defaultPort(
  securityType: DirectoryAuthMethod["securityType"],
  configuredPort: number | null,
) {
  if (securityType === "SSL") {
    // The schema defaults `port` to 389, which never makes sense for LDAPS.
    // Earlier versions ignored `port` and used ldaps' default 636, keep that.
    return configuredPort && configuredPort !== DEFAULT_LDAP_PORT
      ? configuredPort
      : DEFAULT_LDAPS_PORT;
  }
  return configuredPort ?? DEFAULT_LDAP_PORT;
}

/** Splits a "host[:port]" or "[ipv6][:port]" entry; strips an optional scheme. */
function parseController(entry: string): { host: string; port?: number } {
  const withoutScheme = entry.replace(/^ldaps?:\/\//i, "").replace(/\/.*$/, "");

  const ipv6 = /^\[([^\]]+)\](?::(\d+))?$/.exec(withoutScheme);
  if (ipv6) {
    return {
      host: ipv6[1]!,
      port: ipv6[2] ? Number(ipv6[2]) : undefined,
    };
  }

  const hostPort = /^([^:]+):(\d+)$/.exec(withoutScheme);
  if (hostPort) {
    return { host: hostPort[1]!, port: Number(hostPort[2]) };
  }

  return { host: withoutScheme };
}

/**
 * Builds one endpoint per configured controller (comma, semicolon or
 * whitespace separated). The protocol follows `securityType`
 * (SSL → ldaps://, TLS → ldap:// + StartTLS, NONE → ldap://); a port given in
 * `controllers` wins over the `port` column.
 */
export function buildDirectoryEndpoints(
  authMethod: Pick<
    DirectoryAuthMethod,
    "controllers" | "securityType" | "port"
  >,
): DirectoryEndpoint[] {
  const protocol = authMethod.securityType === "SSL" ? "ldaps" : "ldap";
  const port = defaultPort(authMethod.securityType, authMethod.port);

  return (authMethod.controllers ?? "")
    .split(/[\s,;]+/)
    .filter(Boolean)
    .map((entry) => {
      const controller = parseController(entry);
      const host =
        isIP(controller.host) === 6 ? `[${controller.host}]` : controller.host;
      return {
        url: `${protocol}://${host}:${controller.port ?? port}`,
        host: controller.host,
        startTLS: authMethod.securityType === "TLS",
      };
    });
}

/** Returns the attribute used to look up the login name, or null if invalid. */
export function getUidAttribute(
  authMethod: Pick<DirectoryAuthMethod, "type" | "uidAttribute">,
): string | null {
  if (authMethod.type === "AD") return AD_UID_ATTRIBUTE;
  const configured = authMethod.uidAttribute?.trim();
  const attribute =
    configured && configured.length > 0 ? configured : DEFAULT_UID_ATTRIBUTE;
  return ATTRIBUTE_NAME_PATTERN.test(attribute) ? attribute : null;
}

export function buildUserFilter(uidAttribute: string, userName: string) {
  if (!ATTRIBUTE_NAME_PATTERN.test(uidAttribute)) {
    throw new Error("Invalid LDAP attribute name.");
  }
  return `(${uidAttribute}=${escapeLDAPSearchFilter(userName)})`;
}

function startTlsOptions(host: string): ConnectionOptions {
  // `host` drives certificate hostname verification for the upgraded socket;
  // SNI (`servername`) must not be an IP address.
  return isIP(host) ? { host } : { host, servername: host };
}

async function safeUnbind(client: Client) {
  try {
    await client.unbind();
  } catch {
    // Connection already gone.
  }
}

export type DirectoryProfile = {
  userName: string;
  displayName: string | null;
  /** The account's `mail` attribute, lower case; null if unset or invalid. */
  email: string | null;
};

/** Attributes holding a human-readable name, in order of preference. */
const DISPLAY_NAME_ATTRIBUTES = ["displayName", "cn"] as const;
/** Email address, in AD ("E-mail" on the General tab) and inetOrgPerson. */
const MAIL_ATTRIBUTE = "mail";
/** Attributes read for a profile, besides the login name. */
const PROFILE_ATTRIBUTES = [...DISPLAY_NAME_ATTRIBUTES, MAIL_ATTRIBUTE];

function firstValue(value: unknown): string | null {
  const first = Array.isArray(value) ? (value as unknown[])[0] : value;
  if (typeof first === "string") return first.trim() || null;
  if (Buffer.isBuffer(first)) return first.toString("utf8").trim() || null;
  return null;
}

function displayNameOf(entry: Record<string, unknown>): string | null {
  for (const attribute of DISPLAY_NAME_ATTRIBUTES) {
    const value = firstValue(entry[attribute]);
    if (value) return value;
  }
  return null;
}

export function emailOf(entry: Record<string, unknown>): string | null {
  const parsed = emailSchema.safeParse(firstValue(entry[MAIL_ATTRIBUTE]));
  return parsed.success ? parsed.data : null;
}

function profileOf(
  userName: string,
  entry: Record<string, unknown>,
): DirectoryProfile {
  return { userName, displayName: displayNameOf(entry), email: emailOf(entry) };
}

type ValidDirectoryMethod = DirectoryAuthMethod & {
  baseDN: string;
  userName: string;
  password: string;
};

/** Checks the configuration; logs and returns null if it is unusable. */
function prepare(authMethod: DirectoryAuthMethod) {
  const tag = `[${authMethod.type}]`;
  if (authMethod.type !== "LDAP" && authMethod.type !== "AD") return null;
  if (!authMethod.baseDN || !authMethod.userName || !authMethod.password) {
    console.error(`${tag} Auth method is missing baseDN or bind credentials.`);
    return null;
  }

  const uidAttribute = getUidAttribute(authMethod);
  if (!uidAttribute) {
    console.error(`${tag} Invalid uidAttribute configured.`);
    return null;
  }

  const endpoints = buildDirectoryEndpoints(authMethod);
  if (endpoints.length === 0) {
    console.error(`${tag} No controllers configured.`);
    return null;
  }

  return {
    tag,
    method: authMethod as ValidDirectoryMethod,
    uidAttribute,
    endpoints,
    serviceUser: authMethod.userName + (authMethod.accountSuffix ?? ""),
  };
}

/**
 * Connects to the first reachable controller and binds the service account.
 * Returns null when no controller accepted the connection.
 */
async function connectServiceAccount(
  config: NonNullable<ReturnType<typeof prepare>>,
) {
  for (const endpoint of config.endpoints) {
    const client = new Client({
      url: endpoint.url,
      timeout: OPERATION_TIMEOUT_MS,
      connectTimeout: CONNECT_TIMEOUT_MS,
    });
    try {
      if (endpoint.startTLS) {
        await client.startTLS(startTlsOptions(endpoint.host));
      }
      await client.bind(config.serviceUser, config.method.password);
      return { client, endpoint };
    } catch (error) {
      // Connection or service-account problem: try the next controller.
      console.error(
        `${config.tag} Could not connect/bind service account to ${endpoint.url}:`,
        error instanceof Error ? error.message : error,
      );
      await safeUnbind(client);
    }
  }
  return null;
}

/**
 * Verifies the credentials against the directory and returns the account's
 * profile, or null if they are invalid or the directory is unreachable.
 */
export async function authenticateDirectory(
  authMethod: DirectoryAuthMethod,
  userName: string,
  password: string,
): Promise<DirectoryProfile | null> {
  // An empty password would turn the user bind into an unauthenticated bind,
  // which many servers accept.
  if (!userName || !password) return null;
  const config = prepare(authMethod);
  if (!config) return null;

  const connection = await connectServiceAccount(config);
  if (!connection) return null;
  const { client, endpoint } = connection;

  try {
    const { searchEntries } = await client.search(config.method.baseDN, {
      scope: "sub",
      filter: buildUserFilter(config.uidAttribute, userName),
      attributes: ["dn", ...PROFILE_ATTRIBUTES],
      sizeLimit: 2,
    });

    const entry = searchEntries[0];
    if (searchEntries.length !== 1 || !entry) {
      console.warn(
        `${config.tag} Expected exactly one directory entry for login, found ${searchEntries.length}.`,
      );
      return null;
    }

    try {
      await client.bind(entry.dn, password);
    } catch {
      return null;
    }
    return profileOf(userName, entry);
  } catch (error) {
    console.error(
      `${config.tag} Directory lookup failed on ${endpoint.url}:`,
      error instanceof Error ? error.message : error,
    );
    return null;
  } finally {
    await safeUnbind(client);
  }
}

export async function authorizeDirectory(
  authMethod: DirectoryAuthMethod,
  userName: string,
  password: string,
): Promise<boolean> {
  return (await authenticateDirectory(authMethod, userName, password)) != null;
}

/** Upper bound of accounts read from one directory during a sync. */
export const DIRECTORY_LIST_MAX = 10_000;

/** AD: user objects that are not disabled (userAccountControl bit 2). */
const AD_USER_FILTER =
  "(&(objectCategory=person)(objectClass=user)(sAMAccountName=*)(!(userAccountControl:1.2.840.113556.1.4.803:=2)))";

export function buildListFilter(
  authMethod: Pick<DirectoryAuthMethod, "type">,
  uidAttribute: string,
) {
  if (authMethod.type === "AD") return AD_USER_FILTER;
  if (!ATTRIBUTE_NAME_PATTERN.test(uidAttribute)) {
    throw new Error("Invalid LDAP attribute name.");
  }
  return `(${uidAttribute}=*)`;
}

/**
 * Lists the accounts of a directory (below `usersDN`, else `baseDN`) for the
 * user sync. Throws with a readable message when the directory cannot be
 * read, so the sync can report it.
 */
export async function listDirectoryUsers(
  authMethod: DirectoryAuthMethod & { usersDN?: string | null },
): Promise<DirectoryProfile[]> {
  const config = prepare(authMethod);
  if (!config) throw new Error("Incomplete directory configuration.");

  const connection = await connectServiceAccount(config);
  if (!connection) throw new Error("No controller reachable.");
  const { client } = connection;

  try {
    // an empty usersDN means "not set"
    const base = authMethod.usersDN?.trim() || config.method.baseDN; // eslint-disable-line @typescript-eslint/prefer-nullish-coalescing
    const { searchEntries } = await client.search(base, {
      scope: "sub",
      filter: buildListFilter(authMethod, config.uidAttribute),
      attributes: [config.uidAttribute, ...PROFILE_ATTRIBUTES],
      sizeLimit: DIRECTORY_LIST_MAX,
      paged: { pageSize: 500 },
    });

    const profiles = new Map<string, DirectoryProfile>();
    for (const entry of searchEntries) {
      const userName = firstValue(entry[config.uidAttribute]);
      if (!userName || profiles.has(userName)) continue;
      profiles.set(userName, profileOf(userName, entry));
    }
    return [...profiles.values()];
  } finally {
    await safeUnbind(client);
  }
}
