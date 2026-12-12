/**
 * Database seed, run on every container start (`prisma/seed.ts`).
 *
 * - Regular instances: creates the local auth method and the `admin` account
 *   (and resets its password to ADMIN_PASSWORD when that is set).
 * - Demo instances (DEMO=true): replaces everything with the demo data set.
 *
 * Uses relative imports only and nothing that needs the Next.js runtime: it
 * is bundled into the standalone `dist/seed.mjs`.
 */
import type { PrismaClient } from "@prisma/client";
import { hash } from "@node-rs/argon2";
import { ARGON2_OPTIONS } from "./auth/argon2-options";
import { DEMO_ADMIN_USER_NAME, parseDemoConfig } from "./demo/config";
import { resetDemoDatabase } from "./demo/reset";

type EnvSource = Record<string, string | undefined>;

export async function seedDatabase(prisma: PrismaClient, env: EnvSource) {
  const demo = parseDemoConfig(env);
  if (demo.enabled) {
    console.log(
      `[SEED] Demo mode: resetting all data (locale ${demo.locale}).`,
    );
    await resetDemoDatabase(prisma, {
      locale: demo.locale,
      adminPassword: env.ADMIN_PASSWORD,
      demoPassword: env.DEMO_PASSWORD,
    });
    return;
  }

  console.log("[SEED] Starting seeding...");
  let local = await prisma.authMethod.findFirst({
    where: { description: "local" },
  });

  if (local) {
    console.log("[SEED] Default auth method already exists.");
  } else {
    console.log("[SEED] Local auth method doesn't exist, creating now...");
    local = await prisma.authMethod.create({
      data: { description: "local", type: "LOCAL" },
    });
    console.log("[SEED] Created local auth method.");
  }

  await ensureAdminUser(prisma, local.id, env.ADMIN_PASSWORD);
}

async function ensureAdminUser(
  prisma: PrismaClient,
  localAuthMethodId: number,
  adminPassword: string | undefined,
) {
  const user = await prisma.user.findFirst({
    where: { userName: DEMO_ADMIN_USER_NAME },
  });

  if (user) {
    if (!adminPassword) return;

    console.log("[SEED] Updating admin password.");
    await prisma.user.update({
      where: { userName: DEMO_ADMIN_USER_NAME },
      data: { password: await hash(adminPassword, ARGON2_OPTIONS) },
    });
    console.log("[SEED] Updated admin password.");
    return;
  }

  console.log("[SEED] Default admin account doesn't exist, creating now...");
  if (!adminPassword) {
    console.error(
      "[SEED] Can't create admin account, set env variable ADMIN_PASSWORD first.",
    );
    return;
  }

  await prisma.user.create({
    data: {
      userName: DEMO_ADMIN_USER_NAME,
      displayName: "Administrator",
      password: await hash(adminPassword, ARGON2_OPTIONS),
      authMethodId: localAuthMethodId,
      role: "ADMINISTRATOR",
    },
  });
  console.log("[SEED] Created default admin account.");
}
