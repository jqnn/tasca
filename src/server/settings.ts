import type { Prisma } from "@prisma/client";
import type { db as appDb } from "~/server/db";
import {
  DEFAULT_SETTINGS,
  SETTING_KEYS,
  settingsSchema,
  type DirectorySyncResult,
  type Settings,
} from "~/lib/settings";

type SettingsDb = Pick<typeof appDb, "setting">;

/** Internal keys, never part of the editable settings. */
const STATE_KEYS = {
  directorySync: "state.directorySync",
  auditPrune: "state.auditPrune",
  dueDigest: "state.dueDigest",
} as const;

/**
 * Loads all settings. Missing or invalid values (e.g. written by another
 * version) fall back to their defaults, so this never fails on bad data.
 */
export async function getSettings(database: SettingsDb): Promise<Settings> {
  const rows = await database.setting.findMany({
    where: { key: { in: [...SETTING_KEYS] } },
  });
  const settings: Settings = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    const key = row.key as keyof Settings;
    const parsed = settingsSchema.shape[key].safeParse(row.value);
    if (parsed.success) {
      (settings as Record<keyof Settings, unknown>)[key] = parsed.data;
    }
  }
  return settings;
}

/** Stores the given settings; returns the keys whose value changed. */
export async function updateSettings(
  database: SettingsDb & Pick<typeof appDb, "$transaction">,
  next: Settings,
) {
  const current = await getSettings(database);
  const changed = SETTING_KEYS.filter((key) => current[key] !== next[key]).map(
    (key) => ({ key, from: current[key], to: next[key] }),
  );
  if (changed.length === 0) return { settings: current, changed };

  await database.$transaction(
    changed.map(({ key, to }) =>
      database.setting.upsert({
        where: { key },
        create: { key, value: to },
        update: { value: to },
      }),
    ),
  );
  return { settings: next, changed };
}

async function readState<T>(database: SettingsDb, key: string) {
  const row = await database.setting.findUnique({ where: { key } });
  return (row?.value ?? null) as T | null;
}

async function writeState(
  database: SettingsDb,
  key: string,
  value: Prisma.InputJsonValue,
) {
  await database.setting.upsert({
    where: { key },
    create: { key, value },
    update: { value },
  });
}

export function getLastDirectorySync(database: SettingsDb) {
  return readState<DirectorySyncResult>(database, STATE_KEYS.directorySync);
}

export function setLastDirectorySync(
  database: SettingsDb,
  result: DirectorySyncResult,
) {
  return writeState(database, STATE_KEYS.directorySync, result);
}

export type AuditPruneState = { at: string; deleted: number };

export function getLastAuditPrune(database: SettingsDb) {
  return readState<AuditPruneState>(database, STATE_KEYS.auditPrune);
}

export function setLastAuditPrune(
  database: SettingsDb,
  state: AuditPruneState,
) {
  return writeState(database, STATE_KEYS.auditPrune, state);
}

/** Day (`YYYY-MM-DD`) the due digest e-mails were last sent. */
export function getLastDueDigest(database: SettingsDb) {
  return readState<string>(database, STATE_KEYS.dueDigest);
}

export function setLastDueDigest(database: SettingsDb, day: string) {
  return writeState(database, STATE_KEYS.dueDigest, day);
}
