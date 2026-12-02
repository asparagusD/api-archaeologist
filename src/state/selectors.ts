// Pure list selectors (SPEC Feature 3): search, method and origin filters and the request-count
// sort, combined, plus the "k of n" counts. Search text is the user's input, not capture text;
// rows are Safe view-models, so nothing here touches a raw value.
import type { EndpointRow, SafeText } from "../engine/view/types";

export type SortOrder = "requests-desc" | "requests-asc";

export interface Filters {
  /** Matched case-insensitively against the template and the row's original paths. */
  readonly text: string;
  /** Empty: every method. */
  readonly methods: readonly SafeText[];
  /** Empty: every origin. */
  readonly origins: readonly SafeText[];
  /** Rows hidden by default (A3: static assets, preflights) are shown only when asked. */
  readonly showHidden: boolean;
}

export const DEFAULT_FILTERS: Filters = Object.freeze({
  text: "",
  methods: Object.freeze([]),
  origins: Object.freeze([]),
  showHidden: false,
});

export const DEFAULT_SORT: SortOrder = "requests-desc";

function matchesText(row: EndpointRow, needle: string): boolean {
  if (needle === "") return true;
  if (row.template.toLowerCase().includes(needle)) return true;
  return row.searchText.some((p) => p.toLowerCase().includes(needle));
}

function inScope(row: EndpointRow, filters: Filters): boolean {
  return filters.showHidden || !row.hidden;
}

/** The rows to list, in order. Never mutates `rows`; equal counts keep the worker's order. */
export function filterAndSort(
  rows: readonly EndpointRow[],
  filters: Filters,
  sort: SortOrder,
): readonly EndpointRow[] {
  const needle = filters.text.trim().toLowerCase();
  const methods = new Set<string>(filters.methods);
  const origins = new Set<string>(filters.origins);
  const out = rows.filter(
    (r) =>
      inScope(r, filters) &&
      (methods.size === 0 || methods.has(r.method)) &&
      (origins.size === 0 || origins.has(r.origin)) &&
      matchesText(r, needle),
  );
  // Array.prototype.sort is stable (ES2019), so ties stay in the worker's deterministic order.
  const sign = sort === "requests-desc" ? -1 : 1;
  return out.sort((a, b) => sign * (a.requestCount - b.requestCount));
}

export interface ListCounts {
  /** Rows the search and filters let through. */
  readonly matching: number;
  /** Rows in scope: every row, less the hidden ones unless they are shown. */
  readonly total: number;
  /** Rows hidden by default, counted whether shown or not. */
  readonly hidden: number;
}

export function listCounts(
  rows: readonly EndpointRow[],
  filters: Filters,
  sort: SortOrder,
): ListCounts {
  return {
    matching: filterAndSort(rows, filters, sort).length,
    total: rows.filter((r) => inScope(r, filters)).length,
    hidden: rows.filter((r) => r.hidden).length,
  };
}

/** One-entry memo on argument identity, for selectors fed from immutable store snapshots. */
export function memoLast<A extends readonly unknown[], R>(
  fn: (...args: A) => R,
): (...args: A) => R {
  let last: { args: A; result: R } | null = null;
  return (...args: A) => {
    if (
      last !== null &&
      last.args.length === args.length &&
      last.args.every((a, i) => a === args[i])
    )
      return last.result;
    const result = fn(...args);
    last = { args, result };
    return result;
  };
}
