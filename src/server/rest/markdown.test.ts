import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { API_LOCALES } from "./localize";
import { API_MARKDOWN_FILES, renderApiMarkdown } from "./markdown";

describe("docs/API*.md", () => {
  it.each(API_LOCALES)(
    "%s is up to date (run `npm run docs:api`)",
    (locale) => {
      const file = fileURLToPath(
        new URL(`../../../${API_MARKDOWN_FILES[locale]}`, import.meta.url),
      );
      expect(readFileSync(file, "utf8")).toBe(renderApiMarkdown(locale));
    },
  );

  it("links every section of the table of contents", () => {
    for (const locale of API_LOCALES) {
      const markdown = renderApiMarkdown(locale);
      const anchors = new Set(
        [...markdown.matchAll(/^#{2,3} (.+)$/gm)].map((match) =>
          match[1]!
            .toLowerCase()
            .replace(/[^\p{L}\p{N} -]/gu, "")
            .trim()
            .replace(/ /g, "-"),
        ),
      );
      const links = [...markdown.matchAll(/\]\(#([^)]+)\)/g)].map(
        (match) => match[1]!,
      );
      expect(links.length).toBeGreaterThan(0);
      for (const link of links) expect(anchors, locale).toContain(link);
    }
  });
});
