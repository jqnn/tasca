/**
 * Runs once when the Next.js server starts.
 * @see https://nextjs.org/docs/app/guides/instrumentation
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.DEMO !== "true") return;

  const { startDemoResetScheduler } = await import("~/server/demo/scheduler");
  startDemoResetScheduler();
}
