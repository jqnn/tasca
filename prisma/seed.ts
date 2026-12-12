import * as process from "node:process";

import { PrismaClient } from "@prisma/client";
import { hash } from "@node-rs/argon2";

const prisma = new PrismaClient();

async function reset() {
  console.log("[RESET] Resetting database");
  console.log("[RESET] Delete all users...");
  await prisma.user.deleteMany();
  console.log("[RESET] Delete all auth methods...");
  await prisma.authMethod.deleteMany();
  console.log("[RESET] Delete all teams...");
  await prisma.team.deleteMany();
}

async function createDemoUser(localAuthMethodId: number) {
  if (process.env.DEMO != "true") {
    return;
  }

  const demoPassword = process.env.DEMO_PASSWORD;
  const user = await prisma.user.findFirst({
    where: { userName: "demo" },
  });

  if (user) {
    if (!demoPassword) return;

    console.log("[SEED] Updating demo password.");
    await prisma.user.update({
      where: { userName: "demo" },
      data: { password: await hashPassword(demoPassword) },
    });
    console.log("[SEED] Updated demo password.");

    return;
  }

  console.log("[SEED] Demo account doesn't exist, creating now...");
  if (!demoPassword) {
    console.error(
      "[SEED] Can't create demo account, set env variable DEMO_PASSWORD first.",
    );
    return;
  }

  const hashedPassword = await hashPassword(demoPassword);
  await prisma.user.create({
    data: {
      userName: "demo",
      displayName: "Demo",
      password: hashedPassword,
      authMethodId: localAuthMethodId,
      role: "USER",
    },
  });
  console.log("[SEED] Created demo account.");
}

async function main() {
  if (process.env.DEMO == "true") {
    await reset();
  }

  console.log("[SEED] Starting seeding...");
  const exists = await prisma.authMethod.findFirst({
    where: { description: "local" },
  });

  if (exists) {
    console.log("[SEED] Default auth method already exists.");

    await createAdminUser(exists.id);
    await createDemoUser(exists.id);
    return;
  }

  console.log("[SEED] Local auth method doesn't exist, creating now...");
  const local = await prisma.authMethod.create({
    data: {
      description: "local",
      type: "LOCAL",
    },
  });
  console.log("[SEED] Created local auth method.");

  await createAdminUser(local.id);
  await createDemoUser(local.id);
}

async function createAdminUser(localAuthMethodId: number) {
  const adminPassword = process.env.ADMIN_PASSWORD;
  const user = await prisma.user.findFirst({
    where: { userName: "admin" },
  });

  if (user) {
    if (!adminPassword) {
      return;
    }

    console.log("[SEED] Updating admin password.");
    await prisma.user.update({
      where: { userName: "admin" },
      data: { password: await hashPassword(adminPassword) },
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

  const hashedPassword = await hashPassword(adminPassword);
  await prisma.user.create({
    data: {
      userName: "admin",
      displayName: "Administrator",
      password: hashedPassword,
      authMethodId: localAuthMethodId,
      role: "ADMINISTRATOR",
    },
  });
  console.log("[SEED] Created default admin account.");
}

// Keep in sync with src/server/auth/argon2-options.ts. Not imported from
// there because the Docker runner image does not ship src/.
const ARGON2_OPTIONS = {
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
  outputLen: 32,
};

async function hashPassword(password: string) {
  return hash(password, ARGON2_OPTIONS);
}

main()
  .then()
  .catch((e) => {
    console.error(
      "[SEED] There was an unexpected error while seeding the database.",
    );
    console.error(e);
    process.exit(1);
  })
  .finally(() => {
    console.log("[SEED] Finished seeding database.");
  });
