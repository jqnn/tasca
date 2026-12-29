/** Results per kind (processes, projects, …) of the global search. */
export const SEARCH_RESULTS_PER_KIND = 5;

/** Words of a query beyond this are ignored. */
export const SEARCH_WORDS_MAX = 5;

/**
 * Splits a query into the words that all have to match, without
 * duplicates (case-insensitive).
 */
export function searchWords(query: string) {
  const seen = new Set<string>();
  const words: string[] = [];
  for (const word of query.trim().split(/\s+/)) {
    const key = word.toLowerCase();
    if (word === "" || seen.has(key)) continue;
    seen.add(key);
    words.push(word);
  }
  return words.slice(0, SEARCH_WORDS_MAX);
}

/** Prisma conditions: every word has to match at least one of `match(word)`. */
export function everyWord<T>(words: string[], match: (word: string) => T[]) {
  return words.map((word) => ({ OR: match(word) }));
}

type SearchField = { id: number; label: string; value: string; order: number };

/**
 * What identifies a process in the results: the first filled-in field (in
 * the template's order), or the template's name. `match` is another field
 * that contains a search word, so it is clear why the process was found.
 */
export function processSearchSummary(
  process: { template: { name: string }; InstanceField: SearchField[] },
  words: string[],
) {
  const fields = [...process.InstanceField]
    .filter((field) => field.value.trim() !== "")
    .sort((a, b) => a.order - b.order || a.id - b.id);
  const first = fields[0];
  const lowerWords = words.map((word) => word.toLowerCase());
  const match = fields.find(
    (field) =>
      field !== first &&
      lowerWords.some((word) => field.value.toLowerCase().includes(word)),
  );
  return {
    title: first ? first.value.trim() : process.template.name,
    match: match ? { label: match.label, value: match.value.trim() } : null,
  };
}
