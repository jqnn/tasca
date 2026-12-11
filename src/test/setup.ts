/**
 * Global Vitest setup (see `setupFiles` in vitest.config.ts).
 *
 * Importing the tRPC router tree pulls in `~/server/auth` (next-auth runtime)
 * and `~/server/db` (env validation + PrismaClient). Neither is available or
 * wanted in unit tests, so both are mocked here for every test file. A test can
 * still override them with its own `vi.mock(...)` or use `vi.importActual`.
 */
import { vi } from "vitest";
import { mockDeep } from "vitest-mock-extended";
import type { PrismaClient } from "@prisma/client";

// `server-only` throws outside the react-server condition; tests run plain Node.
vi.mock("server-only", () => ({}));

// `~/env` validates process.env on import; there is no real environment in tests.
process.env.SKIP_ENV_VALIDATION ??= "1";

vi.mock("~/server/auth", () => ({
  auth: vi.fn(async () => null),
  handlers: { GET: vi.fn(), POST: vi.fn() },
  signIn: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("~/server/db", () => ({
  db: mockDeep<PrismaClient>(),
}));
