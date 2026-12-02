// The Evidence strata (C9.7a, SPEC F7, handoff S03i): one endpoint's captured requests in time
// order, newest first, served a page at a time (view.maxEntryIdsPerView) so an endpoint of any
// size stays reachable. Each row is observed: its find number, the HAR's own clock read from
// startedDateTime as written (no time-zone conversion), status, HAR time and the redacted path.
// The endpoint's diagnostics travel with every page; they are value-free already.
import type { EndpointCandidate } from "../endpoints/group.ts";
import { originKey } from "../endpoints/url.ts";
import type { EvidenceStore } from "../har/evidenceStore.ts";
import type { EntryId } from "../model/ids.ts";
import { policy } from "../policy.ts";
import { safePathAndQuery, type ViewContext } from "./safe.ts";
import type { StrataPage, StratumView } from "./types.ts";

/** `YYYY-MM-DDTHH:MM:SS[.fff]`: anchored, fixed widths, linear. */
const STAMP = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})(\.\d{1,9})?/;

const startOf = (stamp: string | undefined) => {
  const t = stamp === undefined ? NaN : Date.parse(stamp);
  return Number.isFinite(t) ? t : null;
};

/** Find numbers of the endpoint, newest first; equal times by find number, descending; entries
 *  with no readable start time last. Deterministic for a capture. */
export function strataOrder(c: EndpointCandidate, store: EvidenceStore): EntryId[] {
  const at = new Map(c.entryIds.map((id) => [id, startOf(store.entry(id)?.meta.startedDateTime)]));
  return [...c.entryIds].sort((a, b) => {
    const x = at.get(a) ?? null;
    const y = at.get(b) ?? null;
    if (x !== y) {
      if (x === null) return 1;
      if (y === null) return -1;
      return y - x;
    }
    return b - a;
  });
}

function stratum(id: EntryId, store: EvidenceStore, ctx: ViewContext, origin: string): StratumView {
  const e = store.entry(id);
  const path = safePathAndQuery(e?.request.url ?? "", origin, ctx);
  if (e === undefined) return { entryId: id, path };
  const stamp = STAMP.exec(e.meta.startedDateTime ?? "");
  return {
    entryId: id,
    ...(stamp === null || startOf(e.meta.startedDateTime) === null
      ? {}
      : { date: stamp[1], clock: `${stamp[2]}${(stamp[3] ?? "").slice(0, 4)}` }),
    ...(e.response?.status === undefined ? {} : { status: e.response.status }),
    ...(e.meta.time === undefined ? {} : { durationMs: e.meta.time }),
    path,
  };
}

/** One page of strata from `offset`, or the page holding find number `find` (null when the
 *  endpoint has no such entry), with `at` its index in time order. */
export function buildStrata(
  c: EndpointCandidate,
  order: readonly EntryId[],
  store: EvidenceStore,
  ctx: ViewContext,
  from: number | { readonly find: number },
): StrataPage | null {
  const size = policy.view.maxEntryIdsPerView;
  let at: number | undefined;
  let offset: number;
  if (typeof from === "number") offset = Math.max(0, Math.floor(from / size) * size);
  else {
    at = order.findIndex((id) => id === from.find);
    if (at < 0) return null;
    offset = Math.floor(at / size) * size;
  }
  const origin = originKey(c.origin.value);
  const { list, count } = store.diagnosticsOf(new Set(c.entryIds), size);
  return {
    endpointId: c.id,
    total: order.length,
    offset,
    rows: order.slice(offset, offset + size).map((id) => stratum(id, store, ctx, origin)),
    ...(at === undefined ? {} : { at }),
    diagnostics: list,
    diagnosticCount: count,
  };
}
