// Endpoint candidates (SPEC Features 2 and 3, A1, A3): entries grouped by origin, method and path
// template, each candidate keeping every original path, its find numbers, and observed counts
// (statuses, captured bodies, known durations), plus its traffic class as an inference with k of
// n support. Entries outside endpoint discovery (non-HTTP schemes, ambiguous URLs) are listed with
// their diagnostics, so candidates plus excluded entries account for every kept entry. Output is
// sorted by (origin, template, method) and numbered ep-1, ep-2, ... after sorting (DATA_MODEL).
import { classifyTraffic, hiddenByDefault, type TrafficClass } from "../classify/trafficClass.ts";
import { inferred, observed, type Claim, type NonEmpty, type TrafficRule } from "../model/claim.ts";
import type { Diagnostic } from "../model/diagnostic.ts";
import type { NormalizedEntry } from "../model/entry.ts";
import { endpointId, type EndpointId, type EntryId } from "../model/ids.ts";
import { policy } from "../policy.ts";
import { normalizePaths, type PathSample, type Template } from "./normalizePaths.ts";
import { originKey, parseRequestUrl, type Origin } from "./url.ts";

export interface StatusCounts {
  /** Observed status codes, ascending, with how many entries returned each. */
  readonly counts: readonly { readonly status: number; readonly count: number }[];
  /** Status 0 or no response (F1). */
  readonly noResponse: number;
  /** A response whose status was not an integer from 100 to 599 (ADR-0004). */
  readonly unknown: number;
}

export interface EndpointCandidate {
  readonly id: EndpointId;
  readonly origin: Claim<Origin>;
  readonly method: Claim<string>;
  readonly template: Claim<Template>;
  /** Every original path, sorted, with its find numbers; the count is the list's length. */
  readonly originalPaths: ReadonlyMap<string, readonly EntryId[]>;
  readonly entryIds: readonly EntryId[];
  readonly statuses: StatusCounts;
  /** Entries whose request or response body text was captured, of all entries. */
  readonly bodies: { readonly request: number; readonly response: number; readonly of: number };
  /** Milliseconds over the entries whose time is known; absent when none is. */
  readonly durations?: {
    readonly count: number;
    readonly min: number;
    readonly median: number;
    readonly max: number;
  };
  readonly trafficClass: Claim<TrafficClass>;
}

export interface Grouping {
  readonly endpoints: readonly EndpointCandidate[];
  /** Kept entries outside endpoint discovery, ascending; each has a diagnostic. */
  readonly excluded: readonly EntryId[];
  readonly diagnostics: readonly Diagnostic[];
}

/** Tie order when two classes are equally frequent: visible first, most specific first. */
const CLASS_ORDER: readonly TrafficClass[] = [
  "api",
  "unsupported",
  "no-response",
  "other",
  "preflight",
  "static-asset",
];

const ids = (list: readonly EntryId[]) => list as unknown as NonEmpty<EntryId>;

/**
 * The candidate's class: the most frequent visible class, else the most frequent hidden one, so
 * one API call keeps the candidate in the list (A3). Mixed classes are a conflict (Uncertain).
 */
function candidateClass(claims: readonly Claim<TrafficClass>[]): Claim<TrafficClass> {
  const counts = new Map<TrafficClass, number>();
  for (const c of claims) counts.set(c.value, (counts.get(c.value) ?? 0) + 1);
  const pick = (visible: boolean) =>
    CLASS_ORDER.filter((c) => counts.has(c) && hiddenByDefault(c) !== visible).sort(
      (a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0),
    )[0];
  const cls = (pick(true) ?? pick(false)) as TrafficClass;
  const order: readonly TrafficRule[] = [...policy.classify.ruleOrder, "A3-default"];
  const supporting = claims.filter((c) => c.value === cls);
  const rules = supporting.map((c) =>
    c.provenance.kind === "inferred" ? c.provenance.rule : "A3-default",
  );
  const rule = order.find((r) => rules.includes(r)) ?? "A3-default";
  return inferred(cls, {
    rule,
    support: supporting.length,
    outOf: claims.length,
    entryIds: supporting.flatMap((c) => c.provenance.entryIds),
    conflict: counts.size > 1,
  });
}

function statusCounts(entries: readonly NormalizedEntry[]): StatusCounts {
  const counts = new Map<number, number>();
  let noResponse = 0;
  let unknown = 0;
  for (const e of entries) {
    if (e.response === undefined) noResponse++;
    else if (e.response.status === undefined) unknown++;
    else counts.set(e.response.status, (counts.get(e.response.status) ?? 0) + 1);
  }
  const list = [...counts].sort(([a], [b]) => a - b).map(([status, count]) => ({ status, count }));
  return { counts: list, noResponse, unknown };
}

const requestCaptured = (e: NormalizedEntry) =>
  (e.request.postData?.text ?? "") !== "" || (e.request.postData?.params?.length ?? 0) > 0;

function durations(entries: readonly NormalizedEntry[]): EndpointCandidate["durations"] {
  const times = entries.flatMap((e) => (e.meta.time === undefined ? [] : [e.meta.time]));
  if (times.length === 0) return undefined;
  times.sort((a, b) => a - b);
  // The lower middle value, so the median is always an observed time.
  const median = times[Math.floor((times.length - 1) / 2)] as number;
  return {
    count: times.length,
    min: times[0] as number,
    median,
    max: times[times.length - 1] as number,
  };
}

export function groupEndpoints(entries: Iterable<NormalizedEntry>): Grouping {
  const byId = new Map<EntryId, NormalizedEntry>();
  const origins = new Map<string, Origin>();
  const classes = new Map<EntryId, Claim<TrafficClass>>();
  const samples: PathSample[] = [];
  const excluded: EntryId[] = [];
  const diagnostics: Diagnostic[] = [];
  for (const e of entries) {
    const url = parseRequestUrl(e.request.url, e.id);
    if (url.kind !== "http") {
      excluded.push(e.id);
      diagnostics.push(url.diagnostic);
      continue;
    }
    const { origin, path, segments } = url.target;
    const key = originKey(origin);
    origins.set(key, origin);
    byId.set(e.id, e);
    classes.set(e.id, classifyTraffic(e, url.target));
    samples.push({ entryId: e.id, origin: key, method: e.request.method, path, segments });
  }
  const endpoints = normalizePaths(samples).map((t, i): EndpointCandidate => {
    const members = t.entryIds.map((id) => byId.get(id) as NormalizedEntry);
    const time = durations(members);
    return {
      id: endpointId(i + 1),
      origin: observed(origins.get(t.origin) as Origin, ids(t.entryIds)),
      method: observed(t.method, ids(t.entryIds)),
      template: t.template,
      originalPaths: t.originalPaths,
      entryIds: t.entryIds,
      statuses: statusCounts(members),
      bodies: {
        request: members.filter(requestCaptured).length,
        response: members.filter((e) => e.response?.content?.text !== undefined).length,
        of: members.length,
      },
      ...(time === undefined ? {} : { durations: time }),
      trafficClass: candidateClass(t.entryIds.map((id) => classes.get(id) as Claim<TrafficClass>)),
    };
  });
  return { endpoints, excluded: excluded.sort((a, b) => a - b), diagnostics };
}
