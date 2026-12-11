import "server-only";

import type { AuthMethod } from "@prisma/client";
import { Client } from "ldapts";
import { isIP } from "node:net";
import type { ConnectionOptions } from "node:tls";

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

export async function authorizeDirectory(
  authMethod: DirectoryAuthMethod,
  userName: string,
  password: string,
): Promise<boolean> {
  const tag = `[${authMethod.type}]`;

  if (authMethod.type !== "LDAP" && authMethod.type !== "AD") return false;
  // An empty password would turn the user bind into an unauthenticated bind,
  // which many servers accept.
  if (!userName || !password) return false;
  if (!authMethod.baseDN || !authMethod.userName || !authMethod.password) {
    console.error(`${tag} Auth method is missing baseDN or bind credentials.`);
    return false;
  }

  const uidAttribute = getUidAttribute(authMethod);
  if (!uidAttribute) {
    console.error(`${tag} Invalid uidAttribute configured.`);
    return false;
  }

  const endpoints = buildDirectoryEndpoints(authMethod);
  if (endpoints.length === 0) {
    console.error(`${tag} No controllers configured.`);
    return false;
  }

  const serviceUser = authMethod.userName + (authMethod.accountSuffix ?? "");
  const filter = buildUserFilter(uidAttribute, userName);

  for (const endpoint of endpoints) {
    const client = new Client({
      url: endpoint.url,
      timeout: OPERATION_TIMEOUT_MS,
      connectTimeout: CONNECT_TIMEOUT_MS,
    });

    try {
      try {
        if (endpoint.startTLS) {
          await client.startTLS(startTlsOptions(endpoint.host));
        }
        await client.bind(serviceUser, authMethod.password);
      } catch (error) {
        // Connection or service-account problem: try the next controller.
        console.error(
          `${tag} Could not connect/bind service account to ${endpoint.url}:`,
          error instanceof Error ? error.message : error,
        );
        continue;
      }

      const { searchEntries } = await client.search(authMethod.baseDN, {
        scope: "sub",
        filter,
        attributes: ["dn"],
        sizeLimit: 2,
      });

      if (searchEntries.length !== 1 || !searchEntries[0]) {
        console.warn(
          `${tag} Expected exactly one directory entry for login, found ${searchEntries.length}.`,
        );
        return false;
      }

      try {
        await client.bind(searchEntries[0].dn, password);
        return true;
      } catch {
        return false;
      }
    } catch (error) {
      console.error(
        `${tag} Directory lookup failed on ${endpoint.url}:`,
        error instanceof Error ? error.message : error,
      );
      return false;
    } finally {
      await safeUnbind(client);
    }
  }

  return false;
}
