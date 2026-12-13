/**
 * Writes the REST API documentation to `docs/API.md` (English) and
 * `docs/API.de.md` (German), generated from `src/server/rest/openapi.ts`.
 *
 *   npm run docs:api
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { API_LOCALES } from "../src/server/rest/localize";
import {
  API_MARKDOWN_FILES,
  renderApiMarkdown,
} from "../src/server/rest/markdown";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
for (const locale of API_LOCALES) {
  const target = join(root, API_MARKDOWN_FILES[locale]);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, renderApiMarkdown(locale));
  console.log(`Wrote ${target}`);
}
