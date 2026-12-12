export const locales = ["en-US", "de-DE"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en-US";

/** Maps a primary language subtag (e.g. `de`) to the locale we ship for it. */
const localeByLanguage: Record<string, Locale> = Object.fromEntries(
  locales.map((locale) => [locale.split("-")[0]!.toLowerCase(), locale]),
);

type LanguageRange = { tag: string; quality: number; index: number };

/**
 * Parses an `Accept-Language` header (RFC 9110 §12.5.4) into language ranges
 * ordered by descending quality; ties keep their header order.
 */
export function parseAcceptLanguage(header: string): LanguageRange[] {
  return header
    .split(",")
    .map((part, index): LanguageRange | null => {
      const [rawTag, ...params] = part.trim().split(";");
      const tag = rawTag?.trim().toLowerCase();
      if (!tag) return null;

      let quality = 1;
      for (const param of params) {
        const [key, value] = param.trim().split("=");
        if (key?.trim().toLowerCase() !== "q" || value === undefined) continue;
        const parsed = Number(value.trim());
        quality = Number.isFinite(parsed)
          ? Math.min(Math.max(parsed, 0), 1)
          : 0;
      }

      return { tag, quality, index };
    })
    .filter((range): range is LanguageRange => range !== null)
    .filter((range) => range.quality > 0)
    .sort((a, b) => b.quality - a.quality || a.index - b.index);
}

/**
 * Picks the best supported locale for an `Accept-Language` header by matching
 * the primary language subtag (`de`, `de-AT`, `de-CH` → `de-DE`). Falls back to
 * {@link defaultLocale} when nothing matches.
 */
export function resolveLocale(
  acceptLanguage: string | null | undefined,
): Locale {
  if (!acceptLanguage) return defaultLocale;

  for (const { tag } of parseAcceptLanguage(acceptLanguage)) {
    if (tag === "*") return defaultLocale;
    const language = tag.split("-")[0];
    const locale = language ? localeByLanguage[language] : undefined;
    if (locale) return locale;
  }

  return defaultLocale;
}
