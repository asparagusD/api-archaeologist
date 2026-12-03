// View-model builders (DATA_MODEL "Safe data", I2): with safe.ts, schemaView.ts and strata.ts,
// the only engine modules that turn capture strings into view data; each such string passes
// through a safe.ts function.
// Builders read the evidence and never change it; claims keep their provenance as ClaimViews
// (evidence-integrity rules 1-3). Lists are in a stable order and capped by `policy.view`.
import { hiddenByDefault, TRAFFIC_RULES, type TrafficRule } from "../classify/trafficClass.ts";
import type { EndpointCandidate } from "../endpoints/group.ts";
import { originKey } from "../endpoints/url.ts";
import type { EvidenceStore, SessionSummary } from "../har/evidenceStore.ts";
import { evidenceLevel, type Claim } from "../model/claim.ts";
import type { NormalizedEntry } from "../model/entry.ts";
import type { EntryId } from "../model/ids.ts";
import { extractParameters, type ParameterClaim } from "../params/extractParameters.ts";
import { policy } from "../policy.ts";
import type { Side } from "../redact/redact.ts";
import {
  safeBody,
  safeCookieValue,
  safeHeaderValue,
  safeNamedValue,
  safeSegment,
  safeTemplate,
  safeToken,
  safeUrl,
  type SafeText,
  type SafeValue,
  type ViewContext,
} from "./safe.ts";
import type {
  BodyView,
  ClaimView,
  EndpointDetail,
  EndpointRow,
  EvidenceView,
  FieldRef,
  FieldView,
  ParameterView,
  SessionView,
  TemplateSegmentView,
  ValueView,
} from "./types.ts";

export function claimView<T>(claim: Claim<T>): ClaimView {
  const p = claim.provenance;
  const ids = p.entryIds;
  const base = {
    level: evidenceLevel(p),
    entryIds: ids.slice(0, policy.view.maxEntryIdsPerView),
    entryCount: ids.length,
  };
  return p.kind === "observed"
    ? { ...base, kind: "observed", support: ids.length, outOf: ids.length, limits: [] }
    : {
        ...base,
        kind: "inferred",
        rule: p.rule,
        support: p.support,
        outOf: p.outOf,
        limits: [...p.limits],
      };
}

const originOf = (c: EndpointCandidate) => originKey(c.origin.value);

/** The fixed words of the rule that chose the endpoint's traffic class (TRAFFIC_RULES). */
function trafficExplanation(c: EndpointCandidate): string {
  const p = c.trafficClass.provenance;
  const rule = (p.kind === "inferred" ? p.rule : "A3-default") as TrafficRule;
  return (TRAFFIC_RULES[rule] ?? TRAFFIC_RULES["A3-default"]).explanation;
}

/** Every field the list search reads for an endpoint, all original paths included (ADR-0043):
 *  the worker's search uses it for rows whose `searchText` stops at the cap. Safe text only. */
export function searchFields(c: EndpointCandidate, ctx: ViewContext): SafeText[] {
  const origin = originOf(c);
  const fields = new Set<SafeText>([
    safeToken(c.method.value, ctx, "url"),
    safeTemplate(c.template.value.segments, origin, ctx),
    safeToken(origin, ctx, "url"),
  ]);
  for (const path of c.originalPaths.keys()) fields.add(safeUrl(path, origin, ctx));
  return [...fields];
}

export function buildRow(c: EndpointCandidate, ctx: ViewContext): EndpointRow {
  const origin = originOf(c);
  const template = safeTemplate(c.template.value.segments, origin, ctx);
  const search = new Set<SafeText>([template]);
  let truncated = false;
  for (const path of c.originalPaths.keys()) {
    if (search.size >= policy.view.maxSearchPathsPerRow) {
      truncated = true;
      break;
    }
    search.add(safeUrl(path, origin, ctx));
  }
  return {
    id: c.id,
    method: safeToken(c.method.value, ctx, "url"),
    template,
    origin: safeToken(origin, ctx, "url"),
    requestCount: c.entryIds.length,
    statuses: c.statuses.counts.map((s) => s.status),
    normalized: c.template.value.rules.length > 0,
    templateLevel: evidenceLevel(c.template.provenance),
    trafficClass: c.trafficClass.value,
    hidden: hiddenByDefault(c.trafficClass.value),
    searchText: [...search],
    searchTruncated: truncated,
    dynamicSegments: c.template.value.segments.flatMap((s, i) =>
      s.kind === "literal" && s.possiblyDynamic !== undefined ? [i] : [],
    ),
  };
}

/** The template's segments one by one: literals redacted like a path segment (numbering shared
 *  with the origin's other withheld segments), parameters with their rules and distinct counts. */
function segmentsView(c: EndpointCandidate, ctx: ViewContext): TemplateSegmentView[] {
  const origin = originOf(c);
  return c.template.value.segments.map((s) =>
    s.kind === "param"
      ? {
          kind: "param",
          name: safeToken(s.name, ctx, "url"),
          rules: [...s.rules],
          distinct: s.distinct,
        }
      : {
          kind: "literal",
          text: safeSegment(s.text, origin, ctx).text,
          ...(s.possiblyDynamic === undefined ? {} : { possiblyDynamic: s.possiblyDynamic }),
        },
  );
}

/** Original paths, most requested first (then by path), redacted like any path. */
function originalPathsView(
  c: EndpointCandidate,
  ctx: ViewContext,
): EndpointDetail["originalPaths"] {
  const origin = originOf(c);
  return [...c.originalPaths]
    .sort(([a, x], [b, y]) => y.length - x.length || (a < b ? -1 : a > b ? 1 : 0))
    .slice(0, policy.view.maxOriginalsPerPage)
    .map(([path, ids]) => ({
      path: safeUrl(path, origin, ctx),
      count: ids.length,
      entryIds: ids.slice(0, policy.view.findNumbersPerOriginal),
    }));
}

export function buildSessionView(
  summary: SessionSummary,
  endpoints: readonly EndpointCandidate[],
  ctx: ViewContext,
): SessionView {
  const origins = [...new Set(endpoints.map(originOf))].sort();
  return {
    ...summary,
    endpoints: endpoints.length,
    hidden: endpoints.filter((c) => hiddenByDefault(c.trafficClass.value)).length,
    origins: origins.map((o) => safeToken(o, ctx, "url")),
  };
}

/** The first entry a value was seen in, and its field, when the value is an indexed field. */
function revealOf(
  p: ParameterClaim,
  value: string,
  ids: readonly EntryId[],
  store: EvidenceStore,
  side: Side,
) {
  const entryId = ids[0];
  const e = entryId === undefined ? undefined : store.entry(entryId);
  if (e === undefined || entryId === undefined || p.location === "path") return undefined;
  const lname = p.name.value.toLowerCase();
  const sameHeader = (h: { lname: string; value: string }) =>
    h.lname === lname && h.value === value;
  if (side === "response") {
    const index = e.response?.headers.findIndex(sameHeader) ?? -1;
    return index < 0
      ? undefined
      : { entryId, field: { location: "response.header", index } as const };
  }
  const index =
    p.location === "query"
      ? e.request.query.findIndex((q) => q.name === p.name.value && q.value === value)
      : e.request.headers.findIndex(sameHeader);
  const location = p.location === "query" ? "request.query" : "request.header";
  return index < 0 ? undefined : { entryId, field: { location, index } as const };
}

function parameterView(
  p: ParameterClaim,
  origin: string,
  store: EvidenceStore,
  ctx: ViewContext,
  side: Side = "request",
): ParameterView {
  const name = p.name.value;
  const values = [...p.values].map(([value, ids]): ValueView => {
    const v: SafeValue =
      p.location === "path"
        ? safeSegment(value, origin, ctx)
        : p.location === "query"
          ? safeNamedValue(name, value, "query", origin, ctx)
          : safeHeaderValue({ name, lname: name.toLowerCase(), value }, side, origin, ctx);
    const reveal = v.redacted ? revealOf(p, value, ids, store, side) : undefined;
    return { text: v.text, count: ids.length, redacted: v.redacted, ...(reveal ? { reveal } : {}) };
  });
  return {
    location: p.location,
    name: safeToken(
      name,
      ctx,
      p.location === "header" ? `${side}.header` : p.location === "query" ? "query" : "url",
    ),
    nameClaim: claimView(p.name),
    values,
    moreValues: p.moreValues,
    type: p.type.value,
    typeClaim: claimView(p.type),
    seenIn: p.presence.seenIn,
    of: p.presence.of,
    ...(p.group === undefined ? {} : { group: p.group.value }),
  };
}

export function buildDetail(
  c: EndpointCandidate,
  store: EvidenceStore,
  ctx: ViewContext,
): EndpointDetail {
  const origin = originOf(c);
  const entries = c.entryIds
    .map((id) => store.entry(id))
    .filter((e): e is NormalizedEntry => e !== undefined);
  const urls = [...new Set(entries.map((e) => e.request.url))];
  const params = extractParameters(c, store);
  const has = (e: NormalizedEntry, lname: string) =>
    e.request.headers.some((h) => h.lname === lname);
  return {
    row: buildRow(c, ctx),
    originalUrls: urls
      .slice(0, policy.view.maxOriginalsPerPage)
      .map((u) => safeUrl(u, origin, ctx)),
    originalCount: urls.length,
    parameters: params.parameters.map((p) => parameterView(p, origin, store, ctx)),
    responseHeaders: params.responseHeaders.map((p) =>
      parameterView(p, origin, store, ctx, "response"),
    ),
    cookieNames: params.cookies.map((k) => ({
      name: safeToken(k.name.value, ctx, "request.cookie"),
      seenIn: k.presence.seenIn,
      of: k.presence.of,
    })),
    auth: {
      authorizationSeen: entries.filter((e) => has(e, "authorization")).length,
      cookieSeen: entries.filter((e) => has(e, "cookie") || e.request.cookies.length > 0).length,
      of: entries.length,
    },
    templateClaim: claimView(c.template),
    segments: segmentsView(c, ctx),
    originalPaths: originalPathsView(c, ctx),
    originalPathCount: c.originalPaths.size,
    statusCounts: c.statuses.counts.map((s) => ({ status: s.status, count: s.entryIds.length })),
    noResponse: c.statuses.noResponse.length,
    unknownStatus: c.statuses.unknown.length,
    bodies: {
      request: c.bodies.request.length,
      response: c.bodies.response.length,
      of: c.bodies.of,
    },
    ...(c.durations === undefined
      ? {}
      : {
          durations: {
            count: c.durations.entryIds.length,
            min: c.durations.min,
            median: c.durations.median,
            max: c.durations.max,
          },
        }),
    traffic: { claim: claimView(c.trafficClass), explanation: trafficExplanation(c) },
  };
}

function fields(
  list: readonly { name: string; value: string }[],
  location: FieldRef["location"],
  where: Parameters<typeof safeToken>[2],
  value: (name: string, value: string) => SafeValue,
  ctx: ViewContext,
): FieldView[] {
  return list.map((f, index) => {
    const v = value(f.name, f.value);
    return {
      name: safeToken(f.name, ctx, where),
      value: v.text,
      redacted: v.redacted,
      field: { location, index },
    };
  });
}

function body(
  text: string | undefined,
  mime: string | undefined,
  base64: boolean,
  side: Side,
  origin: string,
  ctx: ViewContext,
): BodyView {
  const b = safeBody(text, mime, base64, side, origin, ctx);
  return {
    ...b,
    ...(mime === undefined ? {} : { mediaType: safeToken(mime, ctx, `${side}.body`) }),
  };
}

/** One entry's request and response with every value redacted; fields carry reveal references. */
export function buildEvidence(e: NormalizedEntry, origin: string, ctx: ViewContext): EvidenceView {
  const header = (side: Side) => (name: string, value: string) =>
    safeHeaderValue({ name, lname: name.toLowerCase(), value }, side, origin, ctx);
  const req = e.request;
  const res = e.response;
  return {
    entryId: e.id,
    request: {
      method: safeToken(req.method, ctx, "url"),
      url: safeUrl(req.url, origin, ctx),
      headers: fields(req.headers, "request.header", "request.header", header("request"), ctx),
      query: fields(
        req.query,
        "request.query",
        "query",
        (n, v) => safeNamedValue(n, v, "query", origin, ctx),
        ctx,
      ),
      cookies: fields(
        req.cookies,
        "request.cookie",
        "request.cookie",
        (_n, v) => safeCookieValue(v, "request", ctx),
        ctx,
      ),
      body: body(req.postData?.text, req.postData?.mimeType, false, "request", origin, ctx),
    },
    ...(res === undefined
      ? {}
      : {
          response: {
            ...(res.status === undefined ? {} : { status: res.status }),
            ...(res.statusText === undefined
              ? {}
              : { statusText: safeToken(res.statusText, ctx, "response.header") }),
            headers: fields(
              res.headers,
              "response.header",
              "response.header",
              header("response"),
              ctx,
            ),
            cookies: fields(
              res.cookies,
              "response.cookie",
              "response.cookie",
              (_n, v) => safeCookieValue(v, "response", ctx),
              ctx,
            ),
            body: body(
              res.content?.text,
              res.content?.mimeType,
              res.content?.base64 ?? false,
              "response",
              origin,
              ctx,
            ),
          },
        }),
  };
}
