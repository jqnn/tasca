import type { Options } from "@node-rs/argon2";

/**
 * Argon2id parameters (OWASP minimum recommendation: 19 MiB, t=2, p=1).
 * `@node-rs/argon2` uses Argon2id by default.
 *
 * Also bundled into the seed script, so keep this file free of imports with
 * side effects.
 */
export const ARGON2_OPTIONS = {
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
  outputLen: 32,
} as const satisfies Options;
