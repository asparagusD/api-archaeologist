// Parameters of one endpoint candidate (SPEC Feature 4, DATA_MODEL ParameterClaim, A18, A21,
// A23): path parameters from the template (name inferred with the template), query parameters
// from the decoded URL query and request headers by ASCII lower-cased name (names observed),
// each with its distinct values and find numbers, presence k of n and an inferred type; cookie
// names with presence only. Nothing is ever marked required (F4). Values are raw: this runs in
// the worker and redaction happens at the boundary (C5.5). Capture keys live only in Maps.
import type { EndpointCandidate } from "../endpoints/group.ts";
import { inferred, observed, type Claim, type NonEmpty } from "../model/claim.ts";
import type { LimitCode } from "../model/diagnostic.ts";
import type { NormalizedEntry } from "../model/entry.ts";
import type { EntryId } from "../model/ids.ts";
import { policy } from "../policy.ts";
import { inferScalarType, type ObservedValue, type ScalarType } from "./inferScalarType.ts";

export type HeaderGroup = "standard" | "application";

export interface Presence {
  /** Entries of the candidate in which the parameter appeared; "seen in all" when equal. */
  readonly seenIn: number;
  readonly of: number;
}

export interface ParameterClaim {
  readonly location: "path" | "query" | "header";
  /** Path: inferred with the template; query and header: observed (first spelling for headers). */
  readonly name: Claim<string>;
  /** Raw distinct values (worker only), sorted, at most `params.maxDistinctValues`. */
  readonly values: ReadonlyMap<string, readonly EntryId[]>;
  /** Distinct values observed beyond the cap ("and m more"). */
  readonly moreValues: number;
  readonly type: Claim<ScalarType>;
  readonly presence: Presence;
  /** Headers only (A21). */
  readonly group?: Claim<HeaderGroup>;
}

export interface CookieNameClaim {
  readonly name: Claim<string>;
  readonly presence: Presence;
}

export interface EndpointParameters {
  readonly parameters: readonly ParameterClaim[];
  readonly cookies: readonly CookieNameClaim[];
  /** Response header names (C9.5), shaped like header parameters: values, presence over every
   *  entry of the endpoint, A21 group. Shown, never exported as parameters. */
  readonly responseHeaders: readonly ParameterClaim[];
}

export interface EntrySource {
  entry(id: EntryId): NormalizedEntry | undefined;
}

/** Values and entries of one parameter while collecting, keyed by the comparison name. */
class Collector {
  readonly entries = new Set<EntryId>();
  readonly values = new Map<string, Set<EntryId>>();
  /** The display name: the first observed spelling. */
  readonly name: string;
  constructor(name: string) {
    this.name = name;
  }
  add(value: string, id: EntryId): void {
    this.entries.add(id);
    let ids = this.values.get(value);
    if (ids === undefined) this.values.set(value, (ids = new Set()));
    ids.add(id);
  }
}

const byCodeUnit = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const sortedIds = (ids: Iterable<EntryId>) => [...ids].sort((a, b) => a - b);
const nonEmpty = <T>(list: readonly T[]) => list as unknown as NonEmpty<T>;

function isStandardHeader(lname: string): boolean {
  const { browserManagedHeaders: names, browserManagedHeaderPrefixes: prefixes } = policy.classify;
  return names.includes(lname) || prefixes.some((p) => lname.startsWith(p));
}

/** Values in find-number order of first appearance; the first `maxDistinctValues` are kept. */
function valueClaims(c: Collector, of: number) {
  const all = [...c.values].map(([value, ids]): ObservedValue => {
    return { value, entryIds: nonEmpty(sortedIds(ids)) };
  });
  all.sort((a, b) => a.entryIds[0] - b.entryIds[0] || byCodeUnit(a.value, b.value));
  const cap = policy.params.maxDistinctValues;
  const kept = all.slice(0, cap).sort((a, b) => byCodeUnit(a.value, b.value));
  const limits: LimitCode[] = all.length > cap ? ["limit-values"] : [];
  return {
    values: new Map(kept.map((v) => [v.value, v.entryIds] as const)),
    moreValues: all.length - kept.length,
    type: inferScalarType(nonEmpty(all), { limits }),
    presence: { seenIn: c.entries.size, of },
  };
}

function pathParameters(endpoint: EndpointCandidate, of: number): ParameterClaim[] {
  const out: ParameterClaim[] = [];
  endpoint.template.value.segments.forEach((segment, index) => {
    if (segment.kind !== "param") return;
    const c = new Collector(segment.name);
    for (const [path, ids] of endpoint.originalPaths) {
      const value = path.slice(1).split("/")[index] ?? "";
      for (const id of ids) c.add(value, id);
    }
    out.push({
      location: "path",
      name: { value: segment.name, provenance: endpoint.template.provenance },
      ...valueClaims(c, of),
    });
  });
  return out;
}

export function extractParameters(
  endpoint: EndpointCandidate,
  source: EntrySource,
): EndpointParameters {
  const of = endpoint.entryIds.length;
  const query = new Map<string, Collector>();
  const headers = new Map<string, Collector>();
  const responseHeaders = new Map<string, Collector>();
  const cookies = new Map<string, Set<EntryId>>();
  const collect = (map: Map<string, Collector>, key: string, name: string) => {
    let c = map.get(key);
    if (c === undefined) map.set(key, (c = new Collector(name)));
    return c;
  };
  // Entries in find-number order, so a header's first spelling is the first observed one.
  for (const id of sortedIds(endpoint.entryIds)) {
    const e = source.entry(id);
    if (e === undefined) continue;
    for (const q of e.request.query) collect(query, q.name, q.name).add(q.value, id);
    for (const h of e.request.headers) {
      if (h.lname.startsWith(":")) continue; // HTTP/2 pseudo-headers are not parameters (F4)
      collect(headers, h.lname, h.name).add(h.value, id);
    }
    for (const h of e.response?.headers ?? []) {
      if (h.lname.startsWith(":")) continue;
      collect(responseHeaders, h.lname, h.name).add(h.value, id);
    }
    for (const k of e.request.cookies) {
      let ids = cookies.get(k.name);
      if (ids === undefined) cookies.set(k.name, (ids = new Set()));
      ids.add(id);
    }
  }
  const named = (map: Map<string, Collector>) =>
    [...map].sort(([a], [b]) => byCodeUnit(a, b)).map(([key, c]) => ({ key, c }));
  const queryParams = named(query).map(({ c }): ParameterClaim => ({
    location: "query",
    name: observed(c.name, nonEmpty(sortedIds(c.entries))),
    ...valueClaims(c, of),
  }));
  // A21's groups come from the browser-managed request-header list, so only request headers
  // are grouped; a response header gets no group rather than a borrowed one.
  const headerClaims = (map: Map<string, Collector>, grouped: boolean) =>
    named(map).map(({ key, c }): ParameterClaim => {
      const ids = sortedIds(c.entries);
      const group: HeaderGroup = isStandardHeader(key) ? "standard" : "application";
      return {
        location: "header",
        name: observed(c.name, nonEmpty(ids)),
        ...valueClaims(c, of),
        ...(grouped
          ? {
              group: inferred(group, {
                rule: "A21-header-group",
                support: ids.length,
                outOf: ids.length,
                entryIds: ids,
              }),
            }
          : {}),
      };
    });
  const headerParams = headerClaims(headers, true);
  return {
    parameters: [...pathParameters(endpoint, of), ...queryParams, ...headerParams],
    responseHeaders: headerClaims(responseHeaders, false),
    cookies: [...cookies]
      .sort(([a], [b]) => byCodeUnit(a, b))
      .map(([name, ids]) => ({
        name: observed(name, nonEmpty(sortedIds(ids))),
        presence: { seenIn: ids.size, of },
      })),
  };
}
