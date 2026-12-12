import { PrismaClient } from "@prisma/client";
import { getDemoConfig, nextDemoResetAt } from "./config";
import { resetDemoDatabase } from "./reset";

const globalForDemo = globalThis as unknown as {
  tascaDemoResetTimer: ReturnType<typeof setTimeout> | undefined;
};

/** Fire slightly after the boundary so the next run is never the same one. */
const SAFETY_MARGIN_MS = 1_000;

/**
 * Resets the demo data periodically while the server runs (the container
 * start already resets it once via the seed). Runs at wall-clock aligned
 * times, see {@link nextDemoResetAt}.
 */
export function startDemoResetScheduler() {
  const config = getDemoConfig();
  if (!config.enabled || config.resetIntervalMinutes === 0) return;
  // `next dev` may evaluate instrumentation more than once
  if (globalForDemo.tascaDemoResetTimer) return;

  const { resetIntervalMinutes: interval, locale } = config;
  let prisma: PrismaClient | undefined;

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
      prisma ??= new PrismaClient();
      await resetDemoDatabase(prisma, {
        locale,
        adminPassword: process.env.ADMIN_PASSWORD,
        demoPassword: process.env.DEMO_PASSWORD,
      });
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
