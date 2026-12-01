// Engine entry point for the walking skeleton: count the entries of a HAR text. Pure (no DOM,
// React, Tauri or Node), never throws, and returns only a count or a value-free error kind.
// C3 replaces it with the full read → validate → normalize pipeline (ADR-0003, ADR-0004).

export type CountError = "not-json" | "no-log" | "no-entries";

export type CountResult = { ok: true; entries: number } | { ok: false; error: CountError };

function ownField(value: unknown, key: string): unknown {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  return Object.hasOwn(value, key) ? (value as Record<string, unknown>)[key] : undefined;
}

export function countEntries(text: string): CountResult {
  let root: unknown;
  try {
    root = JSON.parse(text);
  } catch {
    // SyntaxError for bad JSON, RangeError for nesting beyond the parser's stack.
    return { ok: false, error: "not-json" };
  }
  const log = ownField(root, "log");
  if (typeof log !== "object" || log === null || Array.isArray(log)) {
    return { ok: false, error: "no-log" };
  }
  const list = ownField(log, "entries");
  if (!Array.isArray(list)) return { ok: false, error: "no-entries" };
  return { ok: true, entries: list.length };
}
