import { PrismaClient } from "@prisma/client";
import { seedDatabase } from "../src/server/seed";

// The logic lives in src/server/seed.ts (shared with the periodic demo
// reset); esbuild bundles it into dist/seed.mjs for the Docker image.
const prisma = new PrismaClient();

seedDatabase(prisma, process.env)
  .then(() => {
    console.log("[SEED] Finished seeding database.");
  })
  .catch((e) => {
    console.error(
      "[SEED] There was an unexpected error while seeding the database.",
    );
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => void prisma.$disconnect());
