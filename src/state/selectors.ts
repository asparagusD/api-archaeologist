// Pure list selectors (SPEC Feature 3): search, method, origin and traffic-class filters and the
// sorts, combined, plus the "k of n" counts and the facets the sidebar offers. Search text is
// the user's input, not capture text; rows are Safe view-models, so nothing here touches a raw
// value. Every sort is stable, so ties keep the worker's deterministic order.
import type { EndpointRow, SafeText } from "../engine/view/types";

export type SortOrder = "requests-desc" | "requests-asc" | "path" | "method";

export interface Filters {
  /** Words matched case-insensitively against method, template, original paths and origin;
   *  every word must match one of them. */
  readonly text: string;
  /** Empty: every method. */
  readonly methods: readonly SafeText[];
  /** Empty: every origin. */
  readonly origins: readonly SafeText[];
  /** Traffic classes switched by the user; a class not named here keeps its default: shown,
   *  unless the worker marks its rows hidden by default (A3: static assets, preflights). */
  readonly traffic: Readonly<Partial<Record<string, boolean>>>;
}

export const DEFAULT_FILTERS: Filters = Object.freeze({
  text: "",
  methods: Object.freeze([]),
  origins: Object.freeze([]),
  traffic: Object.freeze({}),
});

export const DEFAULT_SORT: SortOrder = "requests-desc";

/** The handoff's method order (C03); any other method follows, alphabetically. */
const METHOD_ORDER = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];

const methodRank = (m: string) => {
  const i = METHOD_ORDER.indexOf(m.toUpperCase());
  return i < 0 ? METHOD_ORDER.length : i;
};
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const byMethod = (a: string, b: string) => methodRank(a) - methodRank(b) || byText(a, b);

const SORTS: Readonly<Record<SortOrder, (a: EndpointRow, b: EndpointRow) => number>> = {
  "requests-desc": (a, b) => b.requestCount - a.requestCount,
  "requests-asc": (a, b) => a.requestCount - b.requestCount,
  path: (a, b) => byText(a.template, b.template) || byMethod(a.method, b.method),
  method: (a, b) => byMethod(a.method, b.method) || byText(a.template, b.template),
};

function words(text: string): string[] {
  return text
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w !== "");
}

function matchesWords(row: EndpointRow, needles: readonly string[]): boolean {
  if (needles.length === 0) return true;
  const fields = [row.method, row.template, row.origin, ...row.searchText].map((f) =>
    f.toLowerCase(),
  );
  return needles.every((n) => fields.some((f) => f.includes(n)));
}

/** Whether a row's traffic class is shown under these switches. */
function trafficShown(row: EndpointRow, traffic: Filters["traffic"]): boolean {
  return traffic[row.trafficClass] ?? !row.hidden;
}

/** The rows to list, in order. Never mutates `rows`; ties keep the worker's order. */
export function filterAndSort(
  rows: readonly EndpointRow[],
  filters: Filters,
  sort: SortOrder,
): readonly EndpointRow[] {
  const needles = words(filters.text);
  const methods = new Set<string>(filters.methods);
  const origins = new Set<string>(filters.origins);
  const out = rows.filter(
    (r) =>
      trafficShown(r, filters.traffic) &&
      (methods.size === 0 || methods.has(r.method)) &&
      (origins.size === 0 || origins.has(r.origin)) &&
      matchesWords(r, needles),
  );
  // Array.prototype.sort is stable (ES2019).
  return out.sort(SORTS[sort]);
}

export interface ListCounts {
  /** Rows the search and filters let through. */
  readonly matching: number;
  /** Rows in scope: every row of a shown traffic class. */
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
    total: rows.filter((r) => trafficShown(r, filters.traffic)).length,
    hidden: rows.filter((r) => r.hidden).length,
  };
}

/** The methods present, in the handoff's order. */
export function methodsOf(rows: readonly EndpointRow[]): SafeText[] {
  return [...new Set(rows.map((r) => r.method))].sort(byMethod);
}

/** The origins present, in code-point order. */
export function originsOf(rows: readonly EndpointRow[]): SafeText[] {
  return [...new Set(rows.map((r) => r.origin))].sort(byText);
}

export interface ClassCount {
  readonly cls: string;
  readonly count: number;
  readonly shown: boolean;
}

/** Every traffic class present with its row count and whether it is shown, in code-point
 *  order, so nothing is ever hidden without a count beside its switch. */
export function classCounts(
  rows: readonly EndpointRow[],
  traffic: Filters["traffic"],
): ClassCount[] {
  const by = new Map<string, { count: number; hidden: boolean }>();
  for (const r of rows) {
    const c = by.get(r.trafficClass);
    if (c === undefined) by.set(r.trafficClass, { count: 1, hidden: r.hidden });
    else c.count += 1;
  }
  return [...by.entries()]
    .sort(([a], [b]) => byText(a, b))
    .map(([cls, c]) => ({ cls, count: c.count, shown: traffic[cls] ?? !c.hidden }));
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
