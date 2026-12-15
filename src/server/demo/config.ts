/**
 * Demo mode settings, read from the environment.
 *
 * Kept free of `server-only`, `~/env` and Prisma imports: it is also used by
 * client components (login form, demo error hints) and at server start
 * (`src/server/setup/startup.ts`).
 */

export const DEMO_LOCALES = ["en-US", "de-DE"] as const;
export type DemoLocale = (typeof DEMO_LOCALES)[number];

/** Default interval between two automatic resets of a demo instance. */
export const DEFAULT_DEMO_RESET_INTERVAL_MINUTES = 60;

/** User names of the seeded accounts that visitors must not lock out. */
export const DEMO_ADMIN_USER_NAME = "admin";
export const DEMO_USER_NAME = "demo";
export const PROTECTED_DEMO_USER_NAMES: readonly string[] = [
  DEMO_ADMIN_USER_NAME,
  DEMO_USER_NAME,
];

/**
 * Message of the tRPC error thrown when an action is disabled in demo mode.
 * The client maps it to a translated hint (`demo.restricted`).
 */
export const DEMO_RESTRICTED_MESSAGE = "demo-restricted";

export type DemoAccount = { userName: string; password: string };

export type DemoConfig =
  | { enabled: false }
  | {
      enabled: true;
      /** Minutes between automatic resets; 0 disables them. */
      resetIntervalMinutes: number;
      /** Language of the sample data. */
      locale: DemoLocale;
      /** Accounts shown on the login page (only those with a password). */
      accounts: DemoAccount[];
    };

type EnvSource = Record<string, string | undefined>;

function parseInterval(value: string | undefined): number {
  if (value === undefined || value.trim() === "") {
    return DEFAULT_DEMO_RESET_INTERVAL_MINUTES;
  }
  const minutes = Number(value);
  if (!Number.isInteger(minutes) || minutes < 0) {
    console.warn(
      `[demo] Invalid DEMO_RESET_INTERVAL "${value}", using ${DEFAULT_DEMO_RESET_INTERVAL_MINUTES} minutes.`,
    );
    return DEFAULT_DEMO_RESET_INTERVAL_MINUTES;
  }
  // at most once a week; setTimeout cannot wait much longer anyway
  return Math.min(minutes, 7 * 24 * 60);
}

function parseLocale(value: string | undefined): DemoLocale {
  const locale = DEMO_LOCALES.find(
    (candidate) =>
      candidate.toLowerCase() === value?.trim().toLowerCase() ||
      candidate.split("-")[0] === value?.trim().toLowerCase(),
  );
  return locale ?? "en-US";
}

export function parseDemoConfig(source: EnvSource): DemoConfig {
  if (source.DEMO !== "true") return { enabled: false };

  const accounts: DemoAccount[] = [];
  if (source.DEMO_PASSWORD) {
    accounts.push({ userName: DEMO_USER_NAME, password: source.DEMO_PASSWORD });
  }
  if (source.ADMIN_PASSWORD) {
    accounts.push({
      userName: DEMO_ADMIN_USER_NAME,
      password: source.ADMIN_PASSWORD,
    });
  }

  return {
    enabled: true,
    resetIntervalMinutes: parseInterval(source.DEMO_RESET_INTERVAL),
    locale: parseLocale(source.DEMO_LOCALE),
    accounts,
  };
}

/** Demo settings of the running process. */
export function getDemoConfig(): DemoConfig {
  return parseDemoConfig(process.env);
}

export function isDemoMode(): boolean {
  return process.env.DEMO === "true";
}

/**
 * Resets are aligned to the wall clock (e.g. every full hour for 60 minutes),
 * so every process and every visitor computes the same next reset time
 * without shared state.
 */
export function nextDemoResetAt(intervalMinutes: number, now = Date.now()) {
  const interval = intervalMinutes * 60_000;
  return (Math.floor(now / interval) + 1) * interval;
}
