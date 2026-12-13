import "server-only";

import type { Role } from "@prisma/client";
import type { db as appDb } from "~/server/db";
import {
  listDirectoryUsers,
  type DirectoryProfile,
} from "~/server/auth/directory";
import { audit } from "~/server/audit";
import { getSettings, setLastDirectorySync } from "~/server/settings";
import {
  availableEmail,
  createUserRecord,
  syncDirectoryEmail,
} from "~/server/users";
import { isUniqueViolation } from "~/server/api/prisma-errors";
import { userName as userNameSchema } from "~/lib/validators";
import { DISPLAY_NAME_MAX } from "~/lib/validators/limits";
import type {
  DirectorySyncMethodResult,
  DirectorySyncResult,
} from "~/lib/settings";

type Db = typeof appDb;

/** Chunk size for `IN (...)` lookups. */
const LOOKUP_CHUNK = 500;

const globalForSync = globalThis as unknown as {
  tascaDirectorySyncRunning: boolean | undefined;
};

export function isDirectorySyncRunning() {
  return globalForSync.tascaDirectorySyncRunning === true;
}

function chunks<T>(items: T[], size: number) {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }
  return result;
}

function clipDisplayName(value: string | null) {
  return value ? value.slice(0, DISPLAY_NAME_MAX) : null;
}

/**
 * Brings one directory's accounts into tasca: updates display names and
 * email addresses of existing users of this auth method and, if
 * `importUsers` is set, creates
 * the accounts that do not exist yet. Never deletes users.
 */
async function syncMethod(
  db: Db,
  method: Awaited<ReturnType<typeof loadDirectoryMethods>>[number],
  options: {
    importUsers: boolean;
    personalTeam: boolean;
    role: Role;
  },
): Promise<DirectorySyncMethodResult> {
  const result: DirectorySyncMethodResult = {
    authMethodId: method.id,
    description: method.description,
    found: 0,
    created: 0,
    updated: 0,
    missing: 0,
    skipped: 0,
    error: null,
  };

  let profiles: DirectoryProfile[];
  try {
    profiles = await listDirectoryUsers(method);
  } catch (error) {
    result.error = error instanceof Error ? error.message : String(error);
    return result;
  }
  result.found = profiles.length;

  const existing = new Map<
    string,
    {
      id: number;
      displayName: string | null;
      email: string | null;
      authMethodId: number;
    }
  >();
  for (const names of chunks(
    profiles.map((profile) => profile.userName),
    LOOKUP_CHUNK,
  )) {
    const users = await db.user.findMany({
      where: { userName: { in: names } },
      select: {
        id: true,
        userName: true,
        displayName: true,
        email: true,
        authMethodId: true,
      },
    });
    for (const user of users) existing.set(user.userName, user);
  }

  for (const profile of profiles) {
    const displayName = clipDisplayName(profile.displayName);
    const user = existing.get(profile.userName);

    if (user) {
      if (user.authMethodId !== method.id) {
        // same name, but signs in elsewhere: never take it over
        result.skipped++;
      } else {
        let changed = false;
        if (displayName && user.displayName !== displayName) {
          await db.user.update({
            where: { id: user.id },
            data: { displayName },
          });
          changed = true;
        }
        if (await syncDirectoryEmail(db, user, profile.email)) changed = true;
        if (changed) result.updated++;
      }
      continue;
    }

    if (!options.importUsers) continue;
    if (!userNameSchema.safeParse(profile.userName).success) {
      result.skipped++;
      continue;
    }

    const email = await availableEmail(db, profile.email);
    try {
      await db.$transaction((tx) =>
        createUserRecord(
          tx,
          {
            userName: profile.userName,
            displayName,
            role: options.role,
            authMethodId: method.id,
            password: null,
            email,
          },
          { personalTeam: options.personalTeam },
        ),
      );
      result.created++;
    } catch (error) {
      // created concurrently, e.g. by a first login
      if (isUniqueViolation(error)) {
        result.skipped++;
        continue;
      }
      throw error;
    }
  }

  const listed = new Set(profiles.map((profile) => profile.userName));
  const members = await db.user.findMany({
    where: { authMethodId: method.id },
    select: { userName: true },
  });
  result.missing = members.filter((user) => !listed.has(user.userName)).length;

  return result;
}

function loadDirectoryMethods(db: Db) {
  return db.authMethod.findMany({
    where: { type: { in: ["LDAP", "AD"] } },
    omit: { password: false },
    orderBy: { id: "asc" },
  });
}

/**
 * Synchronises users with every LDAP/AD auth method and stores the result
 * for the settings page. Only one sync runs per process at a time; returns
 * null if one is already running.
 */
export async function runDirectorySync(
  db: Db,
  {
    trigger,
    actor = null,
  }: {
    trigger: DirectorySyncResult["trigger"];
    actor?: { id: number | null; name?: string | null } | null;
  },
): Promise<DirectorySyncResult | null> {
  if (isDirectorySyncRunning()) return null;
  globalForSync.tascaDirectorySyncRunning = true;

  try {
    const startedAt = new Date().toISOString();
    const settings = await getSettings(db);
    const methods = await loadDirectoryMethods(db);

    const results: DirectorySyncMethodResult[] = [];
    for (const method of methods) {
      try {
        results.push(
          await syncMethod(db, method, {
            importUsers: settings.directorySyncImportUsers,
            personalTeam: settings.personalTeamOnCreate,
            role: settings.defaultRole,
          }),
        );
      } catch (error) {
        console.error(
          `[sync] Directory sync of auth method ${method.id} failed:`,
          error,
        );
        results.push({
          authMethodId: method.id,
          description: method.description,
          found: 0,
          created: 0,
          updated: 0,
          missing: 0,
          skipped: 0,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    const result: DirectorySyncResult = {
      startedAt,
      finishedAt: new Date().toISOString(),
      trigger,
      methods: results,
    };
    await setLastDirectorySync(db, result);

    const total = (key: "created" | "updated" | "missing") =>
      results.reduce((sum, method) => sum + method[key], 0);
    await audit(db, {
      action: "DIRECTORY_SYNCED",
      actor,
      details: {
        trigger,
        directories: results.length,
        failed: results.filter((method) => method.error).length,
        created: total("created"),
        updated: total("updated"),
        missing: total("missing"),
      },
    });

    return result;
  } finally {
    globalForSync.tascaDirectorySyncRunning = false;
  }
}
