import { readdirSync } from "node:fs";
import path from "node:path";
import type { PrismaClient } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { type DeepMockProxy, mockReset } from "vitest-mock-extended";
import { db as mockedDb } from "~/server/db";
import { type DatabaseInspection, migrationStatesOf } from "./database";
import { createInitialAdmin, SetupClosedError, setupStepOf } from "./index";

vi.mock(import("~/server/database-adapter"), async (original) => ({
  ...(await original()),
  checkDatabaseConnection: vi.fn(async () => undefined),
}));

const db = mockedDb as unknown as DeepMockProxy<PrismaClient>;

const managed = (
  states: ("applied" | "pending" | "failed")[],
): DatabaseInspection => ({
  state: "managed",
  migrations: states.map((state, index) => ({ name: `m${index}`, state })),
});

describe("setupStepOf", () => {
  it("reports database problems", () => {
    expect(
      setupStepOf({ state: "unreachable", code: "P1001" }, 0, false),
    ).toEqual({ step: "unreachable", code: "P1001" });
    expect(setupStepOf({ state: "foreign" }, 0, false)).toEqual({
      step: "foreign",
    });
    expect(
      setupStepOf({ state: "incomplete", missing: ["User"] }, 0, false),
    ).toEqual({ step: "incomplete", missing: ["User"] });
  });

  it("reports a missing schema", () => {
    expect(setupStepOf({ state: "empty" }, 0, false)).toEqual({
      step: "database",
      failed: [],
    });
    expect(setupStepOf({ state: "baseline" }, 0, false)).toEqual({
      step: "database",
      failed: [],
    });
  });

  it("asks for the administrator once the schema is current", () => {
    expect(setupStepOf(managed(["applied", "applied"]), 0, false)).toEqual({
      step: "admin",
    });
    expect(setupStepOf(managed(["applied", "pending"]), 0, false)).toEqual({
      step: "database",
      failed: [],
    });
    expect(setupStepOf(managed(["applied", "failed"]), 0, false)).toEqual({
      step: "database",
      failed: ["m1"],
    });
  });

  it("loads the demo data instead on demo instances", () => {
    expect(setupStepOf(managed(["applied"]), 0, true)).toEqual({
      step: "demo",
    });
  });

  it("is closed as soon as any user exists, even with pending migrations", () => {
    expect(setupStepOf(managed(["applied", "pending"]), 1, false)).toEqual({
      step: "done",
    });
    expect(setupStepOf(managed(["applied", "failed"]), 3, true)).toEqual({
      step: "done",
    });
    expect(setupStepOf({ state: "baseline" }, 2, false)).toEqual({
      step: "done",
    });
  });
});

describe("migrationStatesOf", () => {
  const at = new Date();
  it("uses the latest attempt that was not rolled back", () => {
    expect(
      migrationStatesOf(
        [{ name: "a" }, { name: "b" }, { name: "c" }, { name: "d" }],
        [
          { migration_name: "a", finished_at: at, rolled_back_at: null },
          { migration_name: "b", finished_at: null, rolled_back_at: null },
          { migration_name: "c", finished_at: null, rolled_back_at: at },
          { migration_name: "c", finished_at: at, rolled_back_at: null },
        ],
      ),
    ).toEqual([
      { name: "a", state: "applied" },
      { name: "b", state: "failed" },
      { name: "c", state: "applied" },
      { name: "d", state: "pending" },
    ]);
  });
});

describe("createInitialAdmin", () => {
  const input = {
    userName: "chief",
    displayName: "Chief Admin",
    email: "chief@example.com",
    password: "correct horse",
  };

  /** A database with every shipped migration applied. */
  function mockManagedDatabase(users: number) {
    const names = readdirSync(
      path.join(process.cwd(), "prisma", "migrations"),
      {
        withFileTypes: true,
      },
    )
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
    db.$queryRaw.mockImplementation(((strings: TemplateStringsArray) =>
      Promise.resolve(
        strings.join("").includes("information_schema")
          ? [{ t: "_prisma_migrations", c: "id" }]
          : names.map((name) => ({
              migration_name: name,
              finished_at: new Date(),
              rolled_back_at: null,
            })),
      )) as never);
    db.user.count.mockResolvedValue(users);
  }

  beforeEach(() => {
    mockReset(db);
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    const globals = globalThis as {
      tascaSetupDone?: boolean;
      tascaDatabaseBusy?: boolean;
    };
    globals.tascaSetupDone = undefined;
    globals.tascaDatabaseBusy = undefined;
    vi.unstubAllEnvs();
    db.setting.findMany.mockResolvedValue([]);
    db.authMethod.findFirst.mockResolvedValue({ id: 3 } as never);
    db.user.create.mockImplementation((({ data }: { data: object }) =>
      Promise.resolve({ id: 1, role: "ADMINISTRATOR", ...data })) as never);
    db.team.create.mockResolvedValue({ id: 9 } as never);
    db.$transaction.mockImplementation(((fn: (tx: unknown) => unknown) =>
      fn(db)) as never);
  });

  it("creates the first administrator with the required email address", async () => {
    mockManagedDatabase(0);

    await expect(createInitialAdmin(input)).resolves.toEqual({
      userName: "chief",
    });
    const [created] = db.user.create.mock.calls[0]!;
    expect(created.data).toMatchObject({
      userName: "chief",
      displayName: "Chief Admin",
      email: "chief@example.com",
      role: "ADMINISTRATOR",
      authMethodId: 3,
    });
    expect(String(created.data.password)).toMatch(/^\$argon2id\$/);
    expect(db.auditLog.create.mock.calls[0]?.[0].data).toMatchObject({
      action: "SETUP_COMPLETED",
    });
  });

  it("refuses once a user exists", async () => {
    mockManagedDatabase(1);
    await expect(createInitialAdmin(input)).rejects.toThrow(SetupClosedError);
    expect(db.user.create.mock.calls).toHaveLength(0);
  });

  it("refuses on demo instances", async () => {
    vi.stubEnv("DEMO", "true");
    mockManagedDatabase(0);
    await expect(createInitialAdmin(input)).rejects.toThrow(SetupClosedError);
  });
});
