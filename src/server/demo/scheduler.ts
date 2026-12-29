import { PrismaClient } from "@prisma/client";
import { getDemoConfig, nextDemoResetAt } from "./config";
import { resetDemoDatabase } from "./reset";
import { createDatabaseAdapter } from "~/server/database-adapter";
import { inspectDatabase, isSchemaCurrent } from "~/server/setup/database";

const globalForDemo = globalThis as unknown as {
  tascaDemoResetTimer: ReturnType<typeof setTimeout> | undefined;
  tascaDemoPrisma: PrismaClient | undefined;
  tascaDemoStarted: boolean | undefined;
};

/** Fire slightly after the boundary so the next run is never the same one. */
const SAFETY_MARGIN_MS = 1_000;

/**
 * Replaces all data with the demo data set (see {@link resetDemoDatabase}),
 * using the passwords and locale from the environment. Does nothing on
 * instances that are not demos.
 */
export async function resetDemoData() {
  const config = getDemoConfig();
  if (!config.enabled) return;

  // a client without the app's `omit` config, as `resetDemoDatabase` expects
  globalForDemo.tascaDemoPrisma ??= new PrismaClient({
    adapter: createDatabaseAdapter(process.env.DATABASE_URL),
  });
  await resetDemoDatabase(globalForDemo.tascaDemoPrisma, {
    locale: config.locale,
    adminPassword: process.env.ADMIN_PASSWORD,
    demoPassword: process.env.DEMO_PASSWORD,
  });
}

/**
 * Resets the demo data unless the schema is missing or outdated: then the
 * setup page has to apply the migrations first.
 */
async function resetIfSchemaCurrent() {
  const inspection = await inspectDatabase();
  if (!isSchemaCurrent(inspection)) {
    console.warn(
      inspection.state === "managed"
        ? "[DEMO] The database has pending or failed migrations. Demo data not reset."
        : "[DEMO] The database is not ready (see the messages above). Demo data not loaded.",
    );
    return;
  }
  await resetDemoData();
}

/**
 * Runs once at server start on demo instances: resets the demo data and then
 * keeps resetting it periodically, at wall-clock aligned times (see
 * {@link nextDemoResetAt}).
 */
export async function startDemo() {
  const config = getDemoConfig();
  if (!config.enabled) return;
  // `next dev` may evaluate instrumentation more than once
  if (globalForDemo.tascaDemoStarted) return;
  globalForDemo.tascaDemoStarted = true;

  console.log(
    `[DEMO] Demo mode: resetting all data (locale ${config.locale}).`,
  );
  try {
    await resetIfSchemaCurrent();
  } catch (error) {
    console.error("[DEMO] Resetting the demo data failed:", error);
  }

  startDemoResetScheduler();
}

function startDemoResetScheduler() {
  const config = getDemoConfig();
  if (!config.enabled || config.resetIntervalMinutes === 0) return;

  const { resetIntervalMinutes: interval } = config;

  const schedule = () => {
    const at = nextDemoResetAt(interval);
    globalForDemo.tascaDemoResetTimer = setTimeout(
      () => void run(),
      at - Date.now() + SAFETY_MARGIN_MS,
    );
    return new Date(at);
  };

  const run = async () => {
    try {
      await resetIfSchemaCurrent();
    } catch (error) {
      console.error("[DEMO] Resetting the demo data failed:", error);
    } finally {
      schedule();
    }
  };

  const first = schedule();
  console.log(
    `[DEMO] Demo data is reset every ${interval} minutes, next reset at ${first.toISOString()}.`,
  );
}
