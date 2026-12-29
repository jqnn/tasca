import { existsSync } from "node:fs";
import { defineConfig } from "prisma/config";

// Only used by the Prisma CLI, which no longer reads `.env` itself. Variables
// that are already set take precedence.
if (existsSync(".env")) process.loadEnvFile(".env");

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // `prisma generate` runs on every install and needs no database
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
