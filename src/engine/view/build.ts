// View-model builders (DATA_MODEL "Safe data", I2): the only engine modules besides safe.ts that
// turn capture strings into view data, and every such string passes through a safe.ts function.
// Builders read the evidence and never change it; claims keep their provenance as ClaimViews
// (evidence-integrity rules 1-3). Lists are in a stable order and capped by `policy.view`.
import { hiddenByDefault } from "../classify/trafficClass.ts";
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
  };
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
function revealOf(p: ParameterClaim, value: string, ids: readonly EntryId[], store: EvidenceStore) {
  const entryId = ids[0];
  const e = entryId === undefined ? undefined : store.entry(entryId);
  if (e === undefined || entryId === undefined || p.location === "path") return undefined;
  const name = p.name.value;
  const index =
    p.location === "query"
      ? e.request.query.findIndex((q) => q.name === name && q.value === value)
      : e.request.headers.findIndex((h) => h.lname === name.toLowerCase() && h.value === value);
  const location = p.location === "query" ? "request.query" : "request.header";
  return index < 0 ? undefined : { entryId, field: { location, index } as const };
}

function parameterView(
  p: ParameterClaim,
  origin: string,
  store: EvidenceStore,
  ctx: ViewContext,
): ParameterView {
  const name = p.name.value;
  const values = [...p.values].map(([value, ids]): ValueView => {
    const v: SafeValue =
      p.location === "path"
        ? safeSegment(value, origin, ctx)
        : p.location === "query"
          ? safeNamedValue(name, value, "query", origin, ctx)
          : safeHeaderValue({ name, lname: name.toLowerCase(), value }, "request", origin, ctx);
    const reveal = v.redacted ? revealOf(p, value, ids, store) : undefined;
    return { text: v.text, count: ids.length, redacted: v.redacted, ...(reveal ? { reveal } : {}) };
  });
  return {
    location: p.location,
    name: safeToken(
      name,
      ctx,
      p.location === "header" ? "request.header" : p.location === "query" ? "query" : "url",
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
