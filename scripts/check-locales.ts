/**
 * Verifies that every locale under `src/messages` defines exactly the same
 * message keys as the reference locale (en-US), and that the same ICU
 * placeholders (`{count}`, …) are used per key.
 *
 *   npx tsx scripts/check-locales.ts
 *
 * Exits with code 1 and lists the differences when the locales diverge.
 */
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

type Messages = { [key: string]: string | Messages };

const REFERENCE_LOCALE = "en-US";
const messagesDir = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "src",
  "messages",
);

function flatten(messages: Messages, prefix = ""): Map<string, string> {
  const result = new Map<string, string>();
  for (const [key, value] of Object.entries(messages)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") {
      result.set(path, value);
    } else {
      for (const [nested, text] of flatten(value, path)) {
        result.set(nested, text);
      }
    }
  }
  return result;
}

/** Top-level ICU argument names, e.g. `{count, plural, …}` → `count`. */
function placeholders(message: string): string[] {
  const names = new Set<string>();
  let depth = 0;
  for (let i = 0; i < message.length; i++) {
    const char = message[i];
    if (char === "{") {
      if (depth === 0) {
        const match = /^\{\s*([A-Za-z0-9_]+)/.exec(message.slice(i));
        if (match?.[1]) names.add(match[1]);
      }
      depth++;
    } else if (char === "}") {
      depth = Math.max(0, depth - 1);
    }
  }
  return [...names].sort();
}

async function loadLocale(locale: string): Promise<Map<string, string>> {
  const url = pathToFileURL(join(messagesDir, locale, "index.ts")).href;
  const mod = (await import(url)) as { default: Messages };
  return flatten(mod.default);
}

async function main() {
  const locales = readdirSync(messagesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

  const reference = await loadLocale(REFERENCE_LOCALE);
  const problems: string[] = [];

  for (const locale of locales.filter((l) => l !== REFERENCE_LOCALE)) {
    const messages = await loadLocale(locale);

    for (const key of reference.keys()) {
      if (!messages.has(key)) problems.push(`${locale}: missing "${key}"`);
    }
    for (const [key, text] of messages) {
      const expected = reference.get(key);
      if (expected === undefined) {
        problems.push(`${locale}: extra key "${key}"`);
        continue;
      }
      const want = placeholders(expected).join(", ");
      const got = placeholders(text).join(", ");
      if (want !== got) {
        problems.push(
          `${locale}: "${key}" uses {${got}} but ${REFERENCE_LOCALE} uses {${want}}`,
        );
      }
    }
  }

  if (problems.length > 0) {
    console.error(`Locale check failed (${problems.length} problems):`);
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }

  console.log(
    `Locale check passed: ${locales.join(", ")} share ${reference.size} keys.`,
  );
}

await main();
