/**
 * Runs once when the Next.js server starts.
 * @see https://nextjs.org/docs/app/guides/instrumentation
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  if (process.env.DEMO === "true") {
    // demo data is replaced periodically; no directory sync or retention
    const { startDemoResetScheduler } = await import("~/server/demo/scheduler");
    startDemoResetScheduler();
    return;
  }

  const [{ startMaintenanceScheduler }, { db }] = await Promise.all([
    import("~/server/maintenance"),
    import("~/server/db"),
  ]);
  startMaintenanceScheduler(db);
}
