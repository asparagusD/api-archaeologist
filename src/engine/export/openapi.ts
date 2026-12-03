// OpenAPI 3.1 documents from the analysis (SPEC F8, ADR-0007, A1, A3, A8, A22): one document per
// observed origin, built as plain data for an encoder (C7.2), never as text. Everything in it is
// a claim of the capture: the one server is the observed origin; paths are the endpoint
// templates; operations are the observed methods; responses are the observed status codes. No
// security scheme, operation id, `default` response or behavioural description is written.
// Every operation, parameter, response and schema carries `x-archaeologist` (evidence.ts).
// Candidates of hidden traffic classes (A3), entries without a usable status (status 0, out of
// range) and methods OpenAPI 3.1 has no field for are left out and counted in `omitted`.
// Captured text enters only through the Safe constructors (redaction, visible escapes); objects
// keyed by captured text are null-prototype, so a key such as "__proto__" stays a literal key.
import { hiddenByDefault } from "../classify/trafficClass.ts";
import type { EndpointCandidate } from "../endpoints/group.ts";
import { originKey, type Origin } from "../endpoints/url.ts";
import type { EvidenceStore, SessionSummary } from "../har/evidenceStore.ts";
import { observed, type NonEmpty } from "../model/claim.ts";
import type { EntryId } from "../model/ids.ts";
import { extractParameters, type ParameterClaim } from "../params/extractParameters.ts";
import { policy } from "../policy.ts";
import { endpointSchemas } from "../schema/endpointSchemas.ts";
import { safeTemplate, safeToken, type SafeText, type ViewContext } from "../view/safe.ts";
import { xEvidence } from "./evidence.ts";
import { content, observedHeaders, parameters, type JsonObject } from "./openapiParts.ts";

export type { JsonObject } from "./openapiParts.ts";

export type OmittedReason =
  | "hidden-class"
  | "unsupported-class"
  | "no-response"
  | "status-unknown"
  | "unsupported-method"
  | "path-key-collision";
const OMITTED_ORDER: readonly OmittedReason[] = [
  "hidden-class",
  "unsupported-class",
  "no-response",
  "status-unknown",
  "unsupported-method",
  "path-key-collision",
];

/** What each omission means, after "N requests" (OpenAPI info.description and Markdown). */
export const OMITTED_TEXT: Readonly<Record<OmittedReason, string>> = {
  "hidden-class": "of hidden traffic classes (static assets, CORS preflights)",
  "unsupported-class":
    "of traffic this version analyses only as plain HTTP (WebSocket upgrades, GraphQL)",
  "no-response": "with no recorded response (status 0)",
  "status-unknown": "with a status outside 100 to 599",
  "unsupported-method": "with a method OpenAPI 3.1 has no field for",
  "path-key-collision": "whose redacted path collided with another endpoint",
};

export interface OpenApiInput {
  readonly endpoints: readonly EndpointCandidate[];
  readonly store: EvidenceStore;
  readonly summary: SessionSummary;
  /** The imported file's name, as the user picked it. */
  readonly sourceName: string;
}

export interface OpenApiOptions {
  /** Include static assets and preflights (A3); off by default. */
  readonly includeHidden?: boolean;
}

export interface OpenApiExport {
  readonly origin: SafeText;
  readonly document: JsonObject;
  /** Entries left out, by reason, in OMITTED_ORDER; reasons with no entries are absent. */
  readonly omitted: readonly { readonly what: OmittedReason; readonly count: number }[];
}

/** The Path Item fields of OpenAPI 3.1, in the order the specification lists them. */
const OPERATIONS = ["get", "put", "post", "delete", "options", "head", "patch", "trace"] as const;
type Operation = (typeof OPERATIONS)[number];

const DEFAULT_PORT = { http: 80, https: 443 } as const;
const serverUrl = (o: Origin) =>
  `${o.scheme}://${o.host}${o.port === DEFAULT_PORT[o.scheme] ? "" : `:${o.port}`}`;

const byCodeUnit = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const times = (n: number) => (n === 1 ? "once" : `${n} times`);
const nonEmpty = (ids: readonly EntryId[]) => ids as unknown as NonEmpty<EntryId>;

/** HTTP methods are case-sensitive: only the exact upper-case standard names have a field. */
function operationOf(method: string): Operation | undefined {
  const lower = method.toLowerCase();
  return method === method.toUpperCase() && (OPERATIONS as readonly string[]).includes(lower)
    ? (lower as Operation)
    : undefined;
}

function pathParameter(p: ParameterClaim): JsonObject {
  return {
    // The placeholder name is engine-written (A6: id, id2, ...), the same text as in the path key.
    name: p.name.value,
    in: "path",
    required: true, // OpenAPI 3.1 Parameter Object: path parameters MUST be required (SPEC F4)
    schema: { type: p.type.value, "x-archaeologist": xEvidence(p.type.provenance) },
    "x-archaeologist": { ...xEvidence(p.name.provenance), presence: { ...p.presence } },
  };
}

function responses(c: EndpointCandidate, store: EvidenceStore, ctx: ViewContext): JsonObject {
  const groups = endpointSchemas(c, store).filter((g) => g.direction === "response");
  const out: Record<string, JsonObject> = Object.create(null) as Record<string, JsonObject>;
  for (const { status, entryIds } of c.statuses.counts) {
    const body = content(
      groups.filter((g) => g.status === status),
      ctx,
    );
    out[String(status)] = {
      description: `Observed ${times(entryIds.length)}.`,
      ...(body === undefined ? {} : { content: body }),
      "x-archaeologist": xEvidence(observed(status, nonEmpty(entryIds)).provenance),
    };
  }
  return out;
}

function operation(
  c: EndpointCandidate,
  name: Operation,
  path: SafeText,
  store: EvidenceStore,
  ctx: ViewContext,
): JsonObject {
  const n = c.entryIds.length;
  const entries = c.entryIds.map((id) => store.entry(id));
  const seen = (test: (lname: string) => boolean) =>
    entries.filter((e) => e?.request.headers.some((h) => test(h.lname))).length;
  const authorization = seen((l) => l === "authorization");
  const cookie = seen((l) => l === "cookie");
  const rules = c.template.value.rules;
  const noResponse = c.statuses.noResponse.length;
  const lines = [
    `Observed ${times(n)} in this capture.`,
    ...(rules.length > 0
      ? [`Path template inferred: segments replaced by placeholders (rules ${rules.join(", ")}).`]
      : []),
    ...(noResponse > 0 ? [`No response recorded for ${noResponse} of ${n} requests.`] : []),
    ...(authorization > 0
      ? [`Authorization header observed on ${authorization} of ${n} requests (value redacted).`]
      : []),
    ...(cookie > 0
      ? [`Cookie header observed on ${cookie} of ${n} requests (values redacted).`]
      : []),
  ];
  const claims = extractParameters(c, store).parameters;
  const params = [
    ...claims.filter((p) => p.location === "path").map(pathParameter),
    ...parameters(claims, ctx),
  ];
  const headers = observedHeaders(claims, ctx);
  const body = content(
    endpointSchemas(c, store).filter((g) => g.direction === "request"),
    ctx,
  );
  return {
    // The method is one of the eight standard names (operationOf), so it is engine text.
    summary: `Observed ${name.toUpperCase()} ${path}`,
    description: lines.join(" "),
    ...(params.length > 0 ? { parameters: params } : {}),
    ...(body === undefined ? {} : { requestBody: { content: body } }),
    responses: responses(c, store, ctx),
    "x-archaeologist": {
      ...xEvidence(c.template.provenance),
      endpoint: c.id, // engine-written ep-<n>, the same id the UI shows
      requests: n,
      ...(headers.length > 0 ? { observedHeaders: headers } : {}),
      ...(authorization > 0 ? { authorization: { seenIn: authorization, of: n } } : {}),
      ...(cookie > 0 ? { cookie: { seenIn: cookie, of: n } } : {}),
    },
  };
}

/** Collects one origin's operations and what was left out. */
class OriginDocument {
  readonly items = new Map<SafeText, Map<Operation, JsonObject>>();
  readonly omitted = new Map<OmittedReason, number>();
  readonly url: SafeText;
  constructor(url: SafeText) {
    this.url = url;
  }
  omit(what: OmittedReason, count: number): void {
    if (count > 0) this.omitted.set(what, (this.omitted.get(what) ?? 0) + count);
  }
}

function info(d: OriginDocument, input: OpenApiInput, ctx: ViewContext): JsonObject {
  const { entries, kept, skipped } = input.summary;
  const source = safeToken(input.sourceName, ctx, "url");
  const version = policy.export.placeholderVersion;
  const omitted = OMITTED_ORDER.filter((w) => d.omitted.has(w)).map((what) => ({
    what,
    count: d.omitted.get(what) ?? 0,
  }));
  return {
    title: `${d.url} (generated from observed traffic)`,
    version,
    description: [
      `Generated by API Archaeologist from recorded browser traffic in ${source}`,
      `(${entries} entries, ${skipped} skipped). It describes what was observed in this capture`,
      "and what was inferred from it, not the rules of the API. Observed items were seen in the",
      "capture; inferred items (path templates, types, schemas) were derived from samples. Each",
      "operation, parameter, response and schema carries x-archaeologist: classification",
      "(observed or inferred), indicator (Observed once, Observed multiple times, Inferred from",
      "multiple samples or Uncertain), observations, and find numbers (1-based positions in the",
      "HAR's log.entries); inferred items also give the rule and its support, k of n samples.",
      `Secret values are replaced by ${policy.redact.placeholder}. The version ${version} is a`,
      "placeholder, not a version of the API.",
      ...(omitted.length === 0
        ? []
        : [
            `Left out: ${omitted
              .map(
                (o) => `${o.count} ${o.count === 1 ? "entry" : "entries"} ${OMITTED_TEXT[o.what]}`,
              )
              .join("; ")}.`,
          ]),
    ].join(" "),
    "x-archaeologist": { policyVersion: policy.version, entries, kept, skipped, omitted },
  };
}

function document(d: OriginDocument, input: OpenApiInput, ctx: ViewContext): OpenApiExport {
  const paths: Record<string, JsonObject> = Object.create(null) as Record<string, JsonObject>;
  for (const key of [...d.items.keys()].sort(byCodeUnit)) {
    const ops = d.items.get(key) ?? new Map<Operation, JsonObject>();
    const item: Record<string, JsonObject> = {};
    for (const name of OPERATIONS) {
      const o = ops.get(name);
      if (o !== undefined) item[name] = o;
    }
    paths[key] = item;
  }
  const head = info(d, input, ctx);
  return {
    origin: d.url,
    document: { openapi: "3.1.0", info: head, servers: [{ url: d.url }], paths },
    omitted: obj(head["x-archaeologist"]).omitted as OpenApiExport["omitted"],
  };
}

const obj = (v: unknown) => v as JsonObject;

export function buildOpenApi(
  input: OpenApiInput,
  ctx: ViewContext,
  options: OpenApiOptions = {},
): OpenApiExport[] {
  const docs = new Map<string, OriginDocument>();
  for (const c of input.endpoints) {
    const origin = c.origin.value;
    const key = originKey(origin);
    let d = docs.get(key);
    if (d === undefined)
      docs.set(key, (d = new OriginDocument(safeToken(serverUrl(origin), ctx, "url"))));
    const n = c.entryIds.length;
    const name = operationOf(c.method.value);
    // A3, SPEC §10: unsupported traffic is reported in the app, never described in an export.
    if (c.trafficClass.value === "unsupported") d.omit("unsupported-class", n);
    else if (!options.includeHidden && hiddenByDefault(c.trafficClass.value))
      d.omit("hidden-class", n);
    else if (name === undefined) d.omit("unsupported-method", n);
    else {
      d.omit("no-response", c.statuses.noResponse.length);
      d.omit("status-unknown", c.statuses.unknown.length);
      if (c.statuses.counts.length === 0) continue; // nothing observed to describe
      const path = safeTemplate(c.template.value.segments, key, ctx);
      let ops = d.items.get(path);
      if (ops === undefined) d.items.set(path, (ops = new Map<Operation, JsonObject>()));
      if (ops.has(name)) d.omit("path-key-collision", n);
      else ops.set(name, operation(c, name, path, input.store, ctx));
    }
  }
  return [...docs.values()]
    .map((d) => document(d, input, ctx))
    .sort((a, b) => byCodeUnit(a.origin, b.origin));
}
