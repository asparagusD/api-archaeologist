// The list search rule (SPEC Feature 3, ADR-0043), the one copy both sides use: the UI's filter
// over rows (src/state/selectors.ts) and the worker's search over every original path of an
// endpoint whose row stops at the cap (src/worker/handler.ts). The text splits into words,
// case-insensitively; every word must appear in at least one field. Fields are Safe text only.
// Pure, with no imports, so neither the engine nor the UI owns it (ADR-0017).

/** The search words of the user's text: lower case, split on white space, empty ones dropped. */
export function searchWords(text: string): string[] {
  return text
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w !== "");
}

/** Whether every word appears in at least one field (no words: everything matches). */
export function matchesSearch(fields: readonly string[], words: readonly string[]): boolean {
  return matchesLower(
    fields.map((f) => f.toLowerCase()),
    words,
  );
}

/** As `matchesSearch`, for fields already lower-cased (the worker keeps them so, ADR-0043). */
export function matchesLower(lower: readonly string[], words: readonly string[]): boolean {
  return words.length === 0 || words.every((w) => lower.some((f) => f.includes(w)));
}
