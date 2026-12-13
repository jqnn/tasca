import "server-only";

import { createHash, randomBytes } from "node:crypto";
import type { Role } from "@prisma/client";
import type { db as Db } from "~/server/db";

/**
 * Personal API keys for the REST API (`/api/v1`).
 *
 * A key is `tasca_` followed by 32 random bytes in base64url (43 characters).
 * Only its SHA-256 hash is stored: the key has 256 bits of entropy, so a
 * fast hash is enough (no salt or slow KDF needed) and lookups stay a single
 * indexed query.
 */
export const API_KEY_PREFIX = "tasca_";

/** Characters of the key kept in clear text to recognise it in the list. */
const DISPLAY_PREFIX_LENGTH = API_KEY_PREFIX.length + 8;

const API_KEY_PATTERN = /^tasca_[A-Za-z0-9_-]{43}$/;

/** `lastUsedAt` is written at most this often per key. */
export const API_KEY_TOUCH_INTERVAL_MS = 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;

export function hashApiKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

export function generateApiKey() {
  const key = `${API_KEY_PREFIX}${randomBytes(32).toString("base64url")}`;
  return {
    key,
    prefix: key.slice(0, DISPLAY_PREFIX_LENGTH),
    keyHash: hashApiKey(key),
  };
}

export function apiKeyExpiry(
  expiresInDays: number | null,
  now = Date.now(),
): Date | null {
  return expiresInDays === null ? null : new Date(now + expiresInDays * DAY_MS);
}

/**
 * Reads the key from `Authorization: Bearer <key>` or `X-API-Key: <key>`.
 * Returns null when neither header is present.
 */
export function readApiKey(headers: Headers): string | null {
  const authorization = headers.get("authorization");
  if (authorization) {
    const match = /^Bearer\s+(\S+)\s*$/i.exec(authorization);
    return match?.[1] ?? "";
  }
  const header = headers.get("x-api-key");
  return header === null ? null : header.trim();
}

export type ApiKeyPrincipal = {
  apiKeyId: number;
  user: {
    id: number;
    role: Role;
    userName: string;
    displayName: string | null;
  };
};

/**
 * Resolves a key to its (still active) user. Returns null for malformed,
 * unknown and expired keys and for keys of deactivated users. Records the use, throttled to one write per
 * {@link API_KEY_TOUCH_INTERVAL_MS}.
 */
export async function authenticateApiKey(
  database: Pick<typeof Db, "apiKey">,
  key: string,
  now = new Date(),
): Promise<ApiKeyPrincipal | null> {
  if (!API_KEY_PATTERN.test(key)) return null;

  const apiKey = await database.apiKey.findUnique({
    where: { keyHash: hashApiKey(key) },
    select: {
      id: true,
      expiresAt: true,
      lastUsedAt: true,
      user: {
        select: {
          id: true,
          role: true,
          userName: true,
          displayName: true,
          active: true,
        },
      },
    },
  });
  if (!apiKey?.user.active) return null;
  if (apiKey.expiresAt && apiKey.expiresAt.getTime() <= now.getTime()) {
    return null;
  }

  if (
    !apiKey.lastUsedAt ||
    now.getTime() - apiKey.lastUsedAt.getTime() >= API_KEY_TOUCH_INTERVAL_MS
  ) {
    // best effort: a failed bookkeeping write must not fail the request
    await database.apiKey
      .update({ where: { id: apiKey.id }, data: { lastUsedAt: now } })
      .catch(() => undefined);
  }

  const { id, role, userName, displayName } = apiKey.user;
  return { apiKeyId: apiKey.id, user: { id, role, userName, displayName } };
}
