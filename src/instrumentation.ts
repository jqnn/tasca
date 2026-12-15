/**
 * Runs once when the Next.js server starts.
 * @see https://nextjs.org/docs/app/guides/instrumentation
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // `next build` must not touch the database
  if (process.env.NEXT_PHASE === "phase-production-build") return;

  // applies pending migrations; the first administrator is created on /setup
  const { prepareDatabase } = await import("~/server/setup/startup");
  await prepareDatabase();

  if (process.env.DEMO === "true") {
    // loads the demo data now and resets it periodically; no directory sync
    // or retention
    const { startDemo } = await import("~/server/demo/scheduler");
    await startDemo();
    return;
  }

  const [{ startMaintenanceScheduler }, { db }] = await Promise.all([
    import("~/server/maintenance"),
    import("~/server/db"),
  ]);
  startMaintenanceScheduler(db);
}
