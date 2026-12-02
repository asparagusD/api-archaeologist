# Data model

Type sketches for the engine, the worker protocol and the view-models. They refine SPEC §8
(which allows refinement) and are not code; the engine types are in `src/engine/model/`
(`ids.ts`, `diagnostic.ts`, `entry.ts`, `claim.ts`) and the UI contract in
`src/engine/view/types.ts` (ADR-0017). A-numbers
refer to `docs/SPEC_AMENDMENTS.md`, I-numbers to the invariants in `ARCHITECTURE.md`.

## Ids

```ts
type EntryId = number & { readonly __brand: "EntryId" };       // find number: position + 1 (A9)
type EndpointId = string & { readonly __brand: "EndpointId" }; // "ep-<n>", n after sorting
type SessionId = number & { readonly __brand: "SessionId" };   // from the client counter (C2.4 numbers kept)
type RequestId = number;                                       // per session, increasing
type TextRef = number & { readonly __brand: "TextRef" };       // declared, unused (no text table)
```

- `EntryId` is the find number so every fact traces to one HAR entry with no off-by-one (A9).
- `EndpointId` is opaque and assigned after sorting candidates by (origin, template, method), so
  it is deterministic (evidence-integrity rule 6) and carries no capture text.
- `SessionId` lets the client drop answers from a terminated worker (ARCHITECTURE, lifecycle).
- Reveal is addressed by `(entryId, FieldRef)`, an indexed header, cookie, query or form item
  (A13, C5.5); there is no `ValueId`.

## Diagnostics

```ts
interface Diagnostic {
  code: DiagnosticCode;
  severity: "fatal" | "skipped" | "warning" | "info";
  entryId?: EntryId;
  field?: HarField;            // fixed vocabulary: "request.url", "response.content.text", ...
  detail?: { line?: number; column?: number; limit?: number; actual?: number };
}
```

Diagnostics carry codes, HAR field names and numbers only, never capture text, so they can go
to the UI, exports and logs unredacted (untrusted-input rule 7). The UI turns a code into text.

| Severity | Codes |
|---|---|
| fatal | `file-too-large`, `file-read-failed`, `not-json` (line, column), `probably-truncated` (C3.2: the text ends before the JSON value does), `missing-log`, `missing-entries`, `har-too-deep`, `out-of-memory`, `internal-error` |
| skipped | `entry-not-object`, `missing-request`, `missing-method`, `missing-url`, `unparseable-url`, `entry-internal-error` (C3.3: a bug while reading one entry skips only that entry) |
| warning | `malformed-json`, `body-too-large`, `body-too-deep`, `base64-invalid-utf8`, `status-out-of-range` (ADR-0004), `file-above-supported` (ADR-0003), `query-string-mismatch`, `field-wrong-type` (C3.3: a present field of the wrong type was ignored; for lists, `detail.actual` counts the items ignored), `limit-samples`, `limit-array-elements`, `limit-depth`, `limit-properties`, `limit-values`, `limit-type-samples` (ADR-0015: a provenance limit on a parameter type withheld for too few entries, never posted per parameter), `ambiguous-url` (ADR-0012: excluded from endpoint discovery) |
| info | `version-not-1.2`, `no-response`, `body-not-captured`, `unsupported-traffic`, `non-http-scheme` (C4.1: excluded from endpoint discovery) |

## NormalizedEntry

C3.3 writes `src/engine/model/entry.ts`: the entry as the HAR states it, read tolerantly.
Derived fields come later from these: origin and path from `url` (C4.1, `Origin` below) and
body kinds (C6.1, `BodyRef` below).

```ts
interface Header { name: string; lname: string; value: string }  // lname: ASCII lower-case
interface NameValue { name: string; value: string }

interface NormalizedEntry {
  id: EntryId;
  meta: { startedDateTime?: string; time?: number;                // time < 0 in the HAR → absent
          serverIPAddress?: string; pageref?: string;
          resourceType?: string;                                  // Chrome _resourceType (A4)
          webSocketMessages: boolean };                           // _webSocketMessages present
  request: {
    method: string;                 // as observed; compared exactly, so "get" ≠ "GET"
    url: string;                    // the raw string; it parsed as an absolute URL
    query: NameValue[];             // parsed from the URL, decoded, in order (A4)
    queryString?: NameValue[];      // the HAR's own list; disagreement → query-string-mismatch
    headers: Header[]; cookies: NameValue[]; httpVersion?: string;
    postData?: { mimeType?: string; text?: string;
                 params?: { name: string; value?: string; fileName?: string; contentType?: string }[] };
    headersSize?: number; bodySize?: number;                      // -1 in the HAR → absent (A4)
  };
  response?: {                      // absent for no response or status 0 (F1)
    status?: number;                // absent when not an integer 100–599 (ADR-0004)
    statusText?: string; headers: Header[]; cookies: NameValue[];
    content?: { size?: number; mimeType?: string; text?: string; encoding?: string; base64: boolean };
    redirectURL?: string; httpVersion?: string; headersSize?: number; bodySize?: number;
  };
}

interface Origin { scheme: "http" | "https"; host: string; port: number }  // C4.1, explicit port (A1); src/engine/endpoints/url.ts, raw path per ADR-0012

interface BodyRef {                 // sketch; as built in C6.1: ClassifiedBody below
  kind: "json" | "malformed-json" | "text" | "binary" | "not-captured" | "too-large" | "too-deep" | "none";
  mediaType?: string; declaredMimeType?: string; size?: number; text?: TextRef; decodedFromBase64?: boolean;
}
```

- Optional means "absent in the HAR" (or ignored as the wrong type, with a `field-wrong-type`
  warning), never an empty default, so absence stays visible (F1). Missing header and cookie
  lists read as empty lists.
- Header names are compared by `lname` (F1 case-insensitivity); `name` keeps the first observed
  spelling for display (F4).
- Body text stays in the entry (`postData.text`, `content.text`) inside the EvidenceStore; the
  view, schemas and reveal read that one copy. Not built in v0.1.0: a separate text table
  (`TextRef` is declared for it).
- After normalization the worker drops: the file text, the parsed HAR root, `timings`, `cache`
  and other `_` fields. Binary bodies keep their captured text but are never decoded, parsed or
  displayed (F5). JSON bodies are parsed only while summarising, then released.
- Capture-keyed maps are `Map`s, never plain objects (untrusted-input rule 3).

### Body kinds (C6.1, as built)

`src/engine/schema/classifyBody.ts` returns a `ClassifiedBody`: `kind: Claim<BodyKind>` with
`BodyKind` = `json` | `json-sniffed` | `form` | `text` | `html` | `binary` | `empty` | `too-large`,
plus the lower-cased `mediaType`, the observed `declaredMimeType`, the text (absent for binary,
empty and too-large), `decodedFromBase64`, a `parse` outcome (kind `json` only: the value, or
`malformed-json` / `body-too-deep`) and value-free diagnostics. Every kind is observed (from the
declared type and encoding) except `json-sniffed`: a `policy.bodies.sniffMediaTypes` body
(`text/plain`) that parses as an object or array, inferred by rule `F5-json-sniff`, 1 of 1, so
Uncertain. Every kind but `json` and `empty` carries "automatic schema inference unavailable"
(SPEC F5), `json-sniffed` included: only a JSON-family declared type is summarised. No content
type means `text`, never parsed. Base64 is decoded only for textual types (`policy.bodies.text*`
and the JSON family) as strict UTF-8; invalid base64 or UTF-8 stays `binary` (A4). The size
check counts UTF-8 bytes, after decoding. `JSON.parse` runs only after the depth pre-scan.

### Number precision limits (C6.1, pinned in `classifyBody.test.ts`)

Bodies are parsed with `JSON.parse` into IEEE-754 doubles, so the summary sees what a double
holds, not the captured digits (display is unaffected: A15 re-indents the captured tokens):

- **P1, magnitude**: integers beyond 2^53 become the nearest double (`9007199254740993` reads as
  `9007199254740992`) and are still typed `integer`; a fractional literal that large
  (`9007199254740993.5`) has no fraction left and is typed `integer`.
- **P2, fraction**: a fraction finer than double precision vanishes (`1.0000000000000001` reads
  as `1`, typed `integer`); `1.0` and `1e2` are integers by value (ADR-0006); `1e400` overflows
  to `Infinity`, which is not an integer, so it is typed `number`.

Changing the parser or these readings changes inferred types: the tests fail first.

## Provenance and claims

```ts
type Provenance =
  | { kind: "observed"; entryIds: readonly EntryId[] }
  | { kind: "inferred"; rule: RuleId; support: number; outOf: number;
      entryIds: readonly EntryId[]; conflict: boolean; limits: readonly LimitCode[] };

interface Claim<T> { value: T; provenance: Provenance }
type EvidenceLevel = "Observed once" | "Observed multiple times"
                   | "Inferred from multiple samples" | "Uncertain";
```

`support` is the number of samples consistent with the claim, `outOf` the number examined;
`RuleId` names the rule (`N2`, `F4-type`, `F6-required`, ...) so every inference is traceable
(evidence-integrity rule 1). The level is a function of provenance, never stored or scored (F7):

| Provenance | Condition (first match wins) | Level |
|---|---|---|
| observed | `entryIds.length === 1` | Observed once |
| observed | `entryIds.length >= 2` | Observed multiple times |
| inferred | `limits.length > 0` | Uncertain |
| inferred | `conflict` (`oneOf`, mixed values) | Uncertain |
| inferred | `support < 2` | Uncertain |
| inferred | otherwise | Inferred from multiple samples |

## Analysis structures

```ts
interface EndpointCandidate {
  id: EndpointId;
  origin: Claim<Origin>;                                   // observed
  method: Claim<string>;                                   // observed
  template: Claim<{ segments: Segment[]; rules: Rule[] }>; // observed if all literal, else inferred, rule F2-template, n of n (C4.4)
  originalPaths: Map<string, EntryId[]>;                   // every path kept (F2, constraint 6)
  entryIds: EntryId[];
  statuses: { counts: { status: number; entryIds: EntryId[] }[]; noResponse: EntryId[]; unknown: EntryId[] };  // observed (C4.5)
  bodies: { request: EntryId[]; response: EntryId[]; of: number };   // entries with captured body text (C4.5)
  durations?: { entryIds: EntryId[]; min: number; median: number; max: number };  // ms over entries with known time; median = lower middle value
  trafficClass: Claim<"api" | "static-asset" | "preflight" | "no-response" | "unsupported" | "other">;
  // inferred (A3): most frequent visible class, else most frequent hidden one; k of n; mixed = conflict
}
type Rule = "N1" | "N2" | "N3" | "N4";
type Segment = { kind: "literal"; text: string; possiblyDynamic?: "N3" | "N4" }   // weak candidate left literal
             | { kind: "param"; name: string; rules: Rule[]; distinct: number };  // A6, A19, ADR-0013

interface ParameterClaim {                                 // C5.2: src/engine/params/extractParameters.ts
  location: "path" | "query" | "header";                   // "form" (A4) joins with form bodies
  name: Claim<string>;                                     // path: the template's inference; else observed, first spelling
  values: Map<string, EntryId[]>;                          // raw, worker only; first params.maxDistinctValues by find number
  moreValues: number;                                      // distinct values beyond the cap ("and m more")
  type: Claim<"integer" | "number" | "boolean" | "string">; // A16 grammar, A23 minimum; limit-values when capped
  presence: { seenIn: number; of: number };                // observed count, "seen in all" = equal
  group?: Claim<"standard" | "application">;               // headers: A21 list, rule A21-header-group
  // redaction is decided at projection (C5.4); this claim carries no sensitivity mark
}
interface CookieNameClaim { name: Claim<string>; presence: { seenIn: number; of: number } } // names only
interface EndpointParameters {     // C9.5: response headers shaped like header parameters
  parameters: ParameterClaim[]; cookies: CookieNameClaim[];
  responseHeaders: ParameterClaim[];                       // shown, never exported as parameters
}
```

A parameter carries two separate claims, shown and exported separately (G0 review): `type` is
inferred (rule `F4-type`, support = samples consistent with the type, outOf = samples, a sample
being one distinct entry with a value; ADR-0015) and
`presence` is an observed count (F7 "seen in all requests"). Widening is a conflict: values that
mix kinds (`12` and `abc`) give `string` with `conflict: true`, so Uncertain; values that are all
non-numeric, non-boolean text give `string` with no conflict. A narrower type from fewer than
`params.minSamplesForType` entries is withheld: `string` with `limit-type-samples` (A23).

`TypeSummary` is what schemas are emitted from. It stores counts, never values, so a secret's
type can be used without keeping its content (§5.2):

```ts
interface TypeSummary {             // as built in C6.2: src/engine/schema/summary.ts
  samples: number; entryIds: EntryId[];                           // sorted, distinct
  counts: { null: number; boolean: number; integer: number; number: number; string: number };
  scalarBodies: { [K in keyof counts]: EntryId[] };              // distinct find numbers per kind
  deep: number;                                                   // values beyond schema.maxDepth
  object?: { count: number; bodies: EntryId[];                    // distinct find numbers (A5)
             truncated: boolean; withheld: number;                // secret-shaped keys (ADR-0016)
             properties: Map<string, { present: number; summary: TypeSummary }> };  // sorted by name
  array?: { count: number; bodies: EntryId[]; empty: number; partial: number; items?: TypeSummary };
}

// Limits are counts, not a set: `deep`, `partial` and `truncated` become limit-depth,
// limit-array-elements and limit-properties when emitted (C6.3). merge adds counts, unions find
// numbers and keeps maps sorted, so it is commutative and associative with empty() neutral; it is
// not idempotent (counts double). The property cap keeps the names first by UTF-16 code unit:
// top-k of a union equals top-k of the parts' top-ks, so kept names and counts are exact in any
// order. Secret-shaped keys are withheld before the cap. Memory is bounded by (body, path) pairs
// of the parsed bodies used, each within limits.maxBodyBytes.

interface SchemaGroup {             // as built in C6.4: src/engine/schema/endpointSchemas.ts
  direction: "request" | "response"; status?: number; mediaType?: string;   // A2
  state: "inferred" | "unavailable";
  note?: "automatic schema inference unavailable" | "no body could be parsed";
  bodies: number; entryIds: EntryId[]; kinds: { kind: BodyKind; count: number }[];
  sampled?: { observed: number; chosen: number; parsed: number };          // F6 limit, ADR-0019
  schema?: SchemaNode;              // JSON groups only; every node has its own Provenance
}
```

As built in C6.3 (`src/engine/schema/emit.ts`), `SchemaGroup.schema` is a `SchemaNode` tree:
`kind` (`any` = `{}`, `type`, `oneOf` with `branches`), `type`, `properties` (a sorted Map of
`{ node, present, of, required: Claim<boolean>, requiredWithheld }`), `required`, `items`,
`withheld`, `notes` ("depth limit reached", "partial array", "properties truncated", "keys
withheld") and `evidence` (rule `F6-type`, support = outOf = samples at the node, find numbers,
`conflict` for oneOf, limit codes). A branch's support is its kind's count of the node's samples;
an object branch lists its bodies. `toJsonSchema` gives plain JSON Schema 2020-12 with
null-prototype `properties`. Any depth-cut value makes the whole node `{}`, so every examined
sample stays valid (tests/property/emitSoundness.test.ts).

Emitting follows F6 (ADR-0006): integer + number gives `number`; any other mix gives `oneOf`
with one single-type branch per kind and `conflict: true`, and nullable is always a
`{ "type": "null" }` branch, never a type array; a property is required when
`present === object.count` and `object.bodies >= minSamplesForRequired` (A5 as changed: one
body holding many objects is one sample); an array seen only empty has no `items`.

## Safe data

```ts
declare const safe: unique symbol;
type SafeText = string & { readonly [safe]: true };
declare const revealed: unique symbol;
type RevealedValue = string & { readonly [revealed]: true };
```

Only `src/engine/view/safe.ts` creates `SafeText` (C5.5; the builders in `src/engine/view/build.ts`
call it and the view types live in `src/engine/view/types.ts`). As built, the claim-evidence view
below is `ClaimView`, `EvidenceView` is one entry's redacted request and response, and reveal is
addressed by `(entryId, FieldRef)` (an indexed header, cookie, query or form item) instead of
`ValueId`; URLs and bodies are not revealable, since a reveal returns exactly one value. The
types below are as built (C9).

| Function | Produces |
|---|---|
| `safeToken(text, ctx, where)` | a captured token (method, origin, name): value detectors, then control and bidi characters made visible (untrusted-input rule 6) |
| `safeUrl(url, …)`, `safePathAndQuery(url, origin, ctx)` | URL or path and query with userinfo, sensitive query values, path parameters and opaque segments redacted (§5.2, A20, ADR-0009) |
| `safeTemplate(…)`, `safeSegment(segment, origin, ctx)` | templates and single path segments, opaque segments as `REDACTED-<n>` per origin |
| `safeHeaderValue`, `safeNamedValue`, `safeCookieValue` | one header, query or form, or cookie value, redacted by name and shape (`SafeValue`: text and redacted flag) |
| `safeBody(…)` | body text re-indented from the captured tokens with sensitive values replaced (A15), or a `BodyState` |
| `` safeLiteral`...` `` | app-authored text; interpolations must be numbers or `SafeText` |

```ts
interface SessionSummary {        // src/engine/har/evidenceStore.ts, value-free
  entries: number; kept: number; skipped: number;
  diagnostics: DiagnosticGroup[];   // fatal, skipped, warning, info; then code; then field
}
interface SessionView extends SessionSummary {
  endpoints: number; hidden: number; origins: SafeText[];
}
interface DiagnosticGroup {         // one per (code, field): exact count, first find numbers
  code: DiagnosticCode; severity: Severity; field?: HarField; count: number;
  entryIds: EntryId[];              // ascending, at most ingest.findNumbersPerGroup
  detail?: Detail;                  // file-level groups only (no find numbers)
}
interface EndpointRow {
  id: EndpointId; method: SafeText; template: SafeText; origin: SafeText;
  requestCount: number; statuses: number[]; normalized: boolean;
  templateLevel: EvidenceLevel; trafficClass: string; hidden: boolean;   // A3
  searchText: SafeText[];            // deduplicated, capped at view.maxSearchPathsPerRow
  searchTruncated: boolean;          // true: paths beyond the cap are not searched
  dynamicSegments: number[];         // literal segments that may be dynamic (N3, N4), uncertain
}
interface EndpointDetail {          // src/engine/view/types.ts
  row: EndpointRow;
  originalUrls: SafeText[]; originalCount: number;   // first view.maxOriginalsPerPage, exact total
  parameters: ParameterView[]; responseHeaders: ParameterView[];               // C9.5
  cookieNames: { name: SafeText; seenIn: number; of: number }[];
  auth: { authorizationSeen: number; cookieSeen: number; of: number };        // A8
  templateClaim: ClaimView; segments: TemplateSegmentView[];                  // C9.4
  originalPaths: { path: SafeText; count: number; entryIds: EntryId[] }[];
  originalPathCount: number;
  statusCounts: { status: number; count: number }[]; noResponse: number; unknownStatus: number;
  bodies: { request: number; response: number; of: number };                  // captured bodies
  durations?: { count: number; min: number; median: number; max: number };
  traffic: { claim: ClaimView; explanation: string };                         // fixed words (A3)
}
interface ParameterView {
  location: "path" | "query" | "header"; name: SafeText; nameClaim: ClaimView;
  values: ValueView[]; moreValues: number;
  type: string; typeClaim: ClaimView;                // inferred
  seenIn: number; of: number;                        // observed count
  group?: "standard" | "application";                // headers, A21
}
interface ValueView { text: SafeText; count: number; redacted: boolean;
                      reveal?: { entryId: EntryId; field: FieldRef } }
interface ClaimView {
  level: EvidenceLevel; kind: "observed" | "inferred"; rule?: string;
  support: number; outOf: number; limits: string[];
  entryIds: EntryId[]; entryCount: number;            // capped at view.maxEntryIdsPerView
}
// One entry's redacted request and response: EvidenceView; one page of an endpoint's entries in
// time order: StrataPage (C9.7a). Both in src/engine/view/types.ts.
```

Bodies reach the UI through the `evidence` reply (one entry) and the `schemas` reply (below).
Not built in v0.1.0: paging of original URLs beyond `view.maxOriginalsPerPage` and a worker
search past `view.maxSearchPathsPerRow`; every entry's path is reachable through `strata` pages.

The UI cannot express "show a raw value": every capture-derived field in these types is
`SafeText`, the UI imports engine types only (layer rule 3) so it cannot call `safe.ts`, and
the one raw type, `RevealedValue`, appears only in the reveal answer and is accepted only by the
reveal component. A cast (`as SafeText`) would bypass the brand; C2.3 adds a lint rule banning
it outside `safe.ts`, and the canary harness (G3) catches anything that slips through (I2).

### Schema view (C6.4, as built)

`src/engine/schema/endpointSchemas.ts` groups an endpoint's bodies (request by media type,
response by status and media type, A2; no body, no group) and infers a schema for JSON groups;
other groups keep their media type and "automatic schema inference unavailable".
`src/engine/view/schemaView.ts` sends each group as a `SchemaGroupView`: direction, status, Safe
media type, state, note, body count, the bodies' find numbers (capped at
`view.maxEntryIdsPerView`, with the total), body kinds with counts, `sampled`, and the tree flattened in
pre-order as `SchemaNodeView`s (depth, role, Safe property name, type, presence k of n, required,
required withheld, notes, `ClaimView`s), capped at `view.maxSchemaNodes`. No body value crosses.

## Worker protocol

```ts
type Envelope = { sessionId: SessionId; requestId: RequestId };

type WorkerRequest = Envelope & (
  | { type: "import"; file: File }
  | { type: "list" }
  | { type: "detail"; endpointId: EndpointId }
  | { type: "evidence"; entryId: EntryId }                            // one entry, redacted
  | { type: "schemas"; endpointId: EndpointId }                      // C6.4, built on first request
  | ({ type: "strata"; endpointId: EndpointId }                      // C9.7a
      & ({ offset: number } | { find: EntryId }))
  | { type: "reveal"; entryId: EntryId; field: FieldRef }            // A13
  | { type: "export"; options: { origins?: string[]; formats: ExportFormat[];   // C7.4
      includeObservedValues?: boolean; includeHidden?: boolean } });          // origins: session keys

type WorkerResponse = Envelope & (
  | { type: "progress"; phase: Phase; done: number; total: number | null; diagnostics?: number }
  | { type: "ready"; summary: SessionView }
  | { type: "invalid"; error: ReadErrorKind; diagnostic: Diagnostic }   // fatal (C3.4)
  | { type: "failed"; diagnostic: Diagnostic }      // code file-read-failed or internal-error
  | { type: "rows"; rows: EndpointRow[] }
  | { type: "detail"; detail: EndpointDetail }
  | { type: "evidence"; evidence: EvidenceView }
  | { type: "schemas"; endpointId: EndpointId; groups: SchemaGroupView[] }  // C6.4 (below)
  | { type: "strata"; page: StrataPage }                                    // C9.7a
  | { type: "revealed"; entryId: EntryId; field: FieldRef; value: RevealedValue;  // A13, the only
      revealCount: number }                                                       // raw value
  | { type: "exported"; bundle: ExportBundle }
  | { type: "refused";
      reason: "no-capture" | "unknown-endpoint" | "unknown-entry" | "unknown-field" });

type Phase = "read" | "parse" | "normalize" | "group";  // bytes read, parse (total null), entries
                                                         // k of n, grouping (total null)
```

Not built in v0.1.0: the `originals` paging and `search` requests planned at G0 (G0_REVIEW).

C3.4: the worker's validator checks every response exactly and rejects unknown keys, codes not
in the diagnostic table, a severity that does not match its code, and field names that are not
dotted HAR identifiers, so a message that could carry captured text is dropped, not shown.

Progress counts come from the loops doing the work (bytes read, entries normalized, endpoints
summarised); `total` is `null` where no honest total exists, and the UI then shows an
indeterminate state (evidence-integrity rule 9). There is no cancel message: a new import
terminates the worker. The client drops a reply whose `sessionId` is not current; the UI store
applies a detail only if its `requestId` is the latest for that endpoint; `revealed` goes to
the reveal component's local state, never to the store (ADR-0008). `includeObservedValues`
resets after every export (A7). Not built in v0.1.0: the §5.3 originals option (deferred in
C10.7 as a product gap); the validator rejects any unknown option key, so it cannot be sent
before it exists. An `exported` reply is checked exactly: file names in the portable alphabet,
fixed media types and formats, report rules and endpoint ids by pattern (C7.4).

## Export bundle

```ts
interface ExportBundle {                                    // C7.4, src/engine/export/bundle.ts
  files: { name: string; mediaType: string; format: ExportFormat; origin: SafeText; text: ExportText }[];
  report: {
    endpoints: number;                                      // written, all origins
    origins: { origin: SafeText; endpoints: number; omitted: { what: OmittedReason; count: number }[] }[];
    redacted: { location: string; rule: string; count: number }[];  // ADR-0007, this export only
    omitted: { what: OmittedReason | "observed-values"; count: number }[];
    sampled: { endpointId: EndpointId; used: number; observed: number }[];
    options: { formats: ExportFormat[]; includeObservedValues: boolean; includeHidden: boolean };
  };
}
// OmittedReason: hidden-class | no-response | status-unknown | unsupported-method | path-key-collision
```

`ExportText` is a brand produced only by the JSON, YAML and Markdown encoders (untrusted-input
rule 8). The report is shown before saving, so the user sees what was redacted, left out or
sampled.

## Policy

All thresholds live in `src/engine/policy.ts` as one versioned object (evidence-integrity rule
4); `policy.version` is written into every export so a reader knows which rules produced it.
The owner is the ADR that decided the value (`docs/adr/`), or the amendment where no ADR
owns it.

| Name | Default | Controls | Why this value | Owner |
|---|---|---|---|---|
| `limits.fileRefuseBytes` | 500 MB | Files above are rejected, naming the limit | SPEC §5.4 | ADR-0003 |
| `version` | `0.20.0` | Written into every export (`x-archaeologist.policyVersion`, Markdown "Rules") | Readers know which rules produced a file | evidence-integrity rule 4 |
| `limits.supportedFileBytes` | 100 MB (kept after C11.2: no budget missed at 150 MB; 8 GB machine unmeasured) | The warn threshold (ADR-0003's `fileWarnBytes`): above it the file is still read and the result carries `file-above-supported`; nothing asks to continue (ADR-0038) | Only measured sizes are promised (constraint 8, A17) | ADR-0003, ADR-0038 |
| `limits.maxHarDepth` | 64 | String-aware nesting pre-scan of the whole file before `JSON.parse` | §5.4 depth rule applied to the file itself | ADR-0003 |
| `limits.maxBodyBytes` | 10 MB | Bodies above are not parsed or displayed | SPEC §5.4 | ADR-0003 |
| `limits.maxBodyJsonDepth` | 64 | Deeper bodies are `too-deep`, not parsed | SPEC §5.4 | ADR-0003 |
| `schema.maxDepth` | 32 | Deeper values become `{}`, Uncertain | SPEC F6 | ADR-0006 |
| `schema.maxSamples` | 100 | Bodies used per endpoint, direction, status, media type: one per find-number window, first and last fixed; every claim of a sampled group carries `limit-samples` | SPEC F6, A2 | ADR-0019 |
| `schema.maxArrayElements` | 1,000 | Elements examined per array | SPEC F6 | ADR-0006 |
| `schema.maxProperties` | 1,000 | Properties kept per object; more marks it truncated | Bounds memory on hostile objects (A18) | ADR-0006 |
| `schema.minSamplesForRequired` | 2 | Distinct bodies needed before `required` is emitted | One body cannot show optionality (A5) | ADR-0006 |
| `params.maxDistinctValues` | 100 | Distinct values kept per parameter; the rest counted | Bounds memory; counts stay exact (A18) | ADR-0006 |
| `params.minSamplesForType` | 2 | Distinct entries needed before a parameter type narrower than `string`; fewer gives `string` with `limit-type-samples` | Wire values are untyped text; one request cannot narrow (A23) | ADR-0015 |
| `normalize.n1Uuid` | `^[0-9A-Fa-f]{8}(-[0-9A-Fa-f]{4}){3}-[0-9A-Fa-f]{12}$` | N1 | SPEC F2; anchored, linear | ADR-0005 |
| `normalize.n2MinDigits` | 5 | N2 all-digit length | SPEC F2 | ADR-0005 |
| `normalize.n4Ulid` | `^[0-7][0-9A-HJKMNP-TV-Z]{25}$` | N4 ULID shape (upper case only) | A19; anchored, linear | ADR-0005 |
| `normalize.n4HexMinLength` | 24 | N4 hex shape `^[0-9a-fA-F]{24,128}$`, built from this and the next row | A19; 24 = MongoDB ObjectId length | ADR-0005 |
| `normalize.n4HexMaxLength` | 128 | Upper bound of the N4 hex shape | Keeps the pattern bounded | ADR-0005 |
| `normalize.n4MinDistinct` | 2 | N4 distinct values in one position | Never merge on one sample (constraint 2) | ADR-0005 |
| `normalize.n3MinDistinct` | 2 | N3 distinct final values, compared after N1, N2, N4 | SPEC F2, A11 | ADR-0005 |
| `normalize.versionMaxParts`, `versionPartMaxDigits`, `extensionMaxLength` | 3, 4, 8 | Segments labelled never a parameter: `v1` to `v1.2.3`, and file names whose extension has a letter | Explains why a segment stays literal (`--explain`); N1–N4 never match these shapes | C4.3 |
| `redact.headerNames` | `authorization`, `proxy-authorization`, `cookie`, `set-cookie`; other headers by the name terms | Header values replaced | SPEC §5.2, A14 | ADR-0007 |
| `redact.nameTerms` | Stored normalized (lower case, separators removed): `token`, `accesstoken`, `refreshtoken`, `apikey`, `password`, `secret`, `session` (SPEC §5.2), plus `clientsecret`, `idtoken`, `sessionid`, `privatekey`, `sid`, `passwd`, `pwd`, `otp`, `signature`, `credentials`, `jsessionid`, `phpsessid` (ADR-0016) | Word match: the whole name without separators (§5.2 whole name, any case), or a word, or two adjacent words joined without separator, equal a term, in query, form, JSON, headers (C5.3: `src/engine/redact/names.ts`) | SPEC §5.2 superset; `tokenizer` stays visible (§9.4) | ADR-0007 |
| `redact.urlHeaders` | `referer`, `location`, `content-location`, `origin` (with the request URL and `redirectURL`, fixed in code) | Values parsed as URLs: userinfo, query values, `;name=value` path parameters and opaque segments redacted | Tokens in redirect and referrer URLs (A20); URLs in any other value are found in its text (ADR-0016, C5.4: `src/engine/redact/redact.ts`) | ADR-0009 |
| (derived, no key) opaque segment shapes | the N4 shapes, plus base64url `^[A-Za-z0-9_-]{32,512}$` containing an upper-case letter, a lower-case letter and a digit, from `normalize.n4*` and `redact.opaqueBase64url*` | Literal path segments withheld as `REDACTED-<n>`, numbered per origin by distinct value | One-off tokens in paths (A20); slugs have no upper case | ADR-0009 |
| `redact.opaqueBase64urlMinLength`, `opaqueBase64urlMaxLength` | 32, 512 | Bounds of the base64url opaque shape; used by the CLI report from C4.5 | ADR-0009 | ADR-0009 |
| `redact.opaqueMaxPadding`, `opaqueTestFileStem` | 2, true | Up to 2 trailing `=` or `%3D` after a base64url body; a file name's stem tested too, extension kept visible | Padded tokens printed in clear in a real capture (C4.G) | ADR-0014 |
| `redact.maxNameLength` | 256 | Longer names are redacted without splitting | Bounds splitter work on hostile keys | ADR-0007 |
| `redact.allCookies` | true | Every request and response cookie value is redacted | Session cookies have arbitrary names (`PHPSESSID`) | ADR-0007 |
| `redact.jwt`, `redact.bearer` | `^eyJ[A-Za-z0-9_-]{4,4096}\.[A-Za-z0-9_-]{4,8192}\.[A-Za-z0-9_-]{0,8192}$`; `^[Bb][Ee][Aa][Rr][Ee][Rr] [!-~]{8,4096}$` | Values redacted whatever their name; the JWT pattern also runs on every path segment (A20) | Anchored, bounded, no nested quantifiers (untrusted-input rule 5) | ADR-0007 |
| `redact.basic`, `keyPrefixes`, `keyPrefixMinTail`/`MaxTail`, `valueHexMinLength`/`MaxLength`, `placeholder` | `^[Bb][Aa][Ss][Ii][Cc] [A-Za-z0-9+/]{4,4096}={0,2}$`; Stripe, GitHub, GitLab, Slack, AWS and npm prefixes confirmed on vendor pages; 16, 512; 32, 512 (one case, a letter a–f and a digit); `[REDACTED]` | Detectors `basic`, `key-prefix`, `opaque-hex`, plus `opaque-base64url` (the ADR-0014 shape) on values (C5.4: `src/engine/redact/valuePatterns.ts`) | Identifiers (UUID, ULID, 24-hex) stay visible in values; placeholder from SPEC §5.2 | ADR-0016 |
| `bodies.binaryMediaPrefixes`, `binaryMediaTypes` | `image/`, `audio/`, `video/`, `font/`; `application/octet-stream` | `binary` kind: never decoded or parsed | SPEC F5 | C6.1 |
| `bodies.htmlMediaTypes`, `formMediaTypes` | `text/html`, `application/xhtml+xml`; `application/x-www-form-urlencoded`, `multipart/form-data` | `html` and `form` kinds, shown as text only | SPEC F5 | C6.1 |
| `bodies.textMediaPrefixes`, `textMediaTypes`, `textMediaSuffixes` | `text/`; form-encoded, `application/xml`, `application/javascript`, `application/xhtml+xml`; `+xml` | With the JSON family, the types decoded from base64 as strict UTF-8 | A4 | C6.1 |
| `bodies.sniffMediaTypes` | `text/plain` | Tried as JSON; an object or array is `json-sniffed` (inferred, Uncertain, still no schema) | Labels JSON mislabelled as text without claiming a schema | C6.1 |
| `classify.ruleOrder` | `A3-websocket`, `A3-preflight`, `A3-graphql`, `A3-no-response`, `A3-resource-api`, `A3-json-response`, `A3-json-request`, `A3-resource-static`, `A3-static-media`, `A3-static-extension`; none → `other` (`A3-default`) | First matching rule names the entry's inferred class | Every API signal before every static one, so an API call is never hidden | A3 (C4.2) |
| `classify.apiResourceTypes`, `jsonMediaTypes`, `jsonMediaSuffixes` | `xhr`, `fetch`; `application/json`, `text/json`; `+json` | `api` class | Script-issued requests and JSON bodies | A3 (C4.2) |
| `classify.staticResourceTypes`, `staticExtensions` | `document`, `stylesheet`, `script`, `image`, `font`, `media`, `manifest`, `texttrack`; `js`, `mjs`, `css`, `map`, images, fonts, audio and video extensions | `static-asset` class | A3 | A3 (C4.2) |
| `classify.staticMediaPrefixes` | `image/`, `font/`, `audio/`, `video/`, `text/css`, `text/javascript`, `application/javascript` | `static-asset` class, with `_resourceType` | A3 | A3 |
| `classify.graphqlPathSegments`, `graphqlMediaTypes` | `graphql`; `application/graphql` | `unsupported` class "GraphQL, not analysed per operation", also for a JSON body with a `query` string (within body limits) | SPEC §10 | A3 (C4.2) |
| `view.hiddenTrafficClasses` | `static-asset`, `preflight` | Hidden from the list by default behind a counted toggle; never deleted | A3 | A3 |
| `classify.browserManagedHeaders`, `browserManagedHeaderPrefixes` | `accept-encoding`, `accept-language`, `user-agent`, `connection`, `host`, `referer`, `origin`, `dnt`, `priority`, `cache-control`, `pragma`; `sec-` | Header parameters labelled "set by the browser" (inferred) and collapsed in the UI; still reported and exported | Keeps API-specific headers visible (A21) | A21 |
| `ingest.normalizeProgressStep` | 1,000 | Normalize progress posted every this many entries and at the last | Message rate only; no claim depends on it | C3.4 |
| `ingest.findNumbersPerGroup` | 5 | Find numbers kept per diagnostic group in the session summary; counts stay exact | Display only | C3.4 |
| `view.maxSearchPathsPerRow` | 50 | Distinct original paths carried per row for UI search; paths beyond it are not searched (`searchTruncated`; worker search not built in v0.1.0) | Keeps `rows` small with 150,000 originals (G0 review) | ADR-0008 |
| `view.maxOriginalsPerPage` | 500 | Original URLs and original paths in a `detail` reply; totals stay exact (paging beyond them not built in v0.1.0) | Detail opens fast; every entry stays reachable through `strata` pages (constraint 6) | ADR-0008 |
| `view.maxEntryIdsPerView` | 500 | Find numbers per `ClaimView` and schema group, rows per `strata` page; `entryCount`/`total` give the totals | Bounds message size | ADR-0008 |
| `view.maxSchemaNodes` | 2,000 | Schema tree nodes per body group in a `schemas` reply; the rest counted in `omittedNodes` | Bounds message size; the schema itself is unchanged | C6.4 |
| `view.findNumbersPerOriginal` | 5 | Find numbers listed per original path in the Overview; the count stays exact | Message size only | C9.4 |
| `export.findNumbersPerClaim` | 20 | Find numbers listed per claim in an export; the rest counted | File size only | C7.1 |
| `export.placeholderVersion` | `0.0.0-observed` | `info.version`; names no version of the API | SPEC F8 example value | SPEC F8 |
| `export.maxOriginalPathsListed`, `maxValuesPerParameter`, `maxValueChars`, `maxExampleBodyChars` | 20, 5, 80, 2,000 | Markdown original paths, observed values per parameter, characters per value and per example body; the rest counted or marked truncated | File size and readability only (A7) | C7.3 |
| `export.maxFileNameChars` | 100 | Longest export file name, suffix and collision counter included | Under the 255-character limit of common file systems (T8) | C7.4 |
| `reveal.holdMs` | 600 | How long a pointer holds a redacted value before it is requested (equals `--dur-hold`) | Deliberate reveal (A13) | ADR-0023 |
| `reveal.autoHideSeconds` | 10 | A revealed value hides itself after this, paused while hovered or focused | §5.3 hides on leaving; a timer also covers a forgotten reveal (A13); the design brief's 10 s | ADR-0008, MOTION.md |

## Worked example

A synthetic capture `example.har` (CANARY values are fixture placeholders, never real):

| # | Request | Response |
|---|---|---|
| 1 | `GET https://api.example.test/users/12345`, `Accept: application/json` | 200 `application/json; charset=utf-8` `{"id":12345,"name":"Ada","email":"ada@example.test"}` |
| 2 | `GET https://api.example.test/users/67890`, `Accept: application/json` | 200 `application/json; charset=utf-8` `{"id":67890,"name":"Grace"}` |
| 3 | `POST https://api.example.test/login`, `Authorization: Bearer CANARY-AUTH-0001`, `Content-Type: application/json`, body `{"username":"ada","password":"CANARY-PW-0001"}` | 200 `application/json` `{"token":"CANARY-TOK-0001","expiresIn":3600}` |

**read**: the `File` is about 2 KB, under `limits.fileRefuseBytes`; the worker reads it as text.
Progress: `{ phase: "read", done: <bytes>, total: <bytes> }`.

**validate**: the depth pre-scan finds 7 levels (root, `log`, `entries`, entry, `request`,
`headers`, header; ≤ 64); `JSON.parse` succeeds; `log.version` is
`"1.2"`; `log.entries` has 3 items. No diagnostics.

**normalize**: three entries, none skipped. Entry 1 becomes:

```ts
{ id: 1, meta: { startedDateTime: "2026-12-01T10:00:00.000Z", time: 42, webSocketMessages: false },
  request: { method: "GET", url: "https://api.example.test/users/12345",
    query: [], headers: [{ name: "Accept", lname: "accept", value: "application/json" }],
    cookies: [] },
  response: { status: 200, statusText: "", headers: [/* Content-Type */], cookies: [],
    content: { size: 52, mimeType: "application/json; charset=utf-8",
               text: "{\"id\":12345,…}", base64: false } } }
```

Origin and path (`https`, `api.example.test`, 443, `/users/12345`) are derived when grouping
(C4.1); body kinds when summarising (C6.1: entry 3's request body is `json`). The file text and
parsed root are released.

**classify**: all three are `api` (JSON response content type, no earlier rule), rule
`A3-json-response`. No value changes; what is secret is decided at projection (**redact**):
request header `authorization` (`redact.headerNames`), request body `$.password` and response
body `$.token` (`redact.nameTerms`).

**group**: `12345` and `67890` are 5-digit segments, so N2 applies to each. Sorted by (origin,
template, method):

| Id | Candidate | Entries | Template provenance | Level |
|---|---|---|---|---|
| `ep-1` | `POST /login` | 3 | observed, entryIds [3] | Observed once |
| `ep-2` | `GET /users/{id}` | 1, 2 | inferred, rule F2-template (rules [N2]), support 2 of 2 | Inferred from multiple samples |

**parameters**:

| Endpoint | Parameter | Values (worker only) | Type claim | Presence |
|---|---|---|---|---|
| `ep-2` | path `id` | `12345` → [1], `67890` → [2] | integer, rule F4-type, 2 of 2: Inferred from multiple samples | 2 of 2 |
| `ep-2` | header `Accept` | `application/json` → [1, 2] | string, 2 of 2: Inferred from multiple samples | 2 of 2 |
| `ep-1` | header `Authorization` | raw value → [3], sensitive | string, 1 of 1: Uncertain | 1 of 1 |
| `ep-1` | header `Content-Type` | `application/json` → [3] | string, 1 of 1: Uncertain | 1 of 1 |

**schemas**: `ep-2`, response, 200, `application/json`, 2 samples used of 2:

```ts
{ samples: 2, entryIds: [1, 2], counts: { /* all 0 */ },
  object: { count: 2, bodies: 2, truncated: false, properties: Map {
    "id"    => { present: 2, summary: { samples: 2, counts: { integer: 2 } } },
    "name"  => { present: 2, summary: { samples: 2, counts: { string: 2 } } },
    "email" => { present: 1, summary: { samples: 1, counts: { string: 1 } } } } },
  limits: Set {} }
```

`id` and `name` are present in 2 of 2 objects from 2 distinct bodies (≥ 2), so they are required;
`email` (1 of 2) is not, and its own claim is Uncertain (support 1). `ep-1` has one request and
one response sample: `required` is omitted (A5) and both schemas are Uncertain; the password
and token properties keep their type (`string`) and no value.

**redact**: the `ep-1` request body as `SafeText`, re-indented from the captured tokens (A15):

```json
{
  "username": "ada",
  "password": "[REDACTED]"
}
```

The `Authorization` value becomes `[REDACTED]` with `reveal: { entryId: 3, field: { location:
"request.header", index: <its position> } }` for a deliberate reveal.

**view**: the `EndpointRow` the UI receives for `ep-2`:

```json
{ "id": "ep-2", "method": "GET", "template": "/users/{id}", "origin": "https://api.example.test",
  "requestCount": 2, "statuses": [200], "normalized": true,
  "templateLevel": "Inferred from multiple samples", "trafficClass": "api", "hidden": false,
  "searchText": ["/users/{id}", "/users/12345", "/users/67890"], "searchTruncated": false,
  "dynamicSegments": [] }
```

**export**: the OpenAPI fragment for `ep-2` with default options (no observed values, A7; one
server, A1):

```yaml
servers:
  - url: https://api.example.test
paths:
  /users/{id}:
    get:
      summary: Observed GET /users/{id}
      description: "Observed 2 times in this capture. Path template inferred: segments replaced by placeholders (rules N2)."
      parameters:
        - name: id
          in: path
          required: true
          schema:
            type: integer
            x-archaeologist: { classification: inferred, indicator: Inferred from multiple samples, observations: 2, rule: F4-type, support: 2, outOf: 2, findNumbers: [1, 2] }
          x-archaeologist: { classification: inferred, indicator: Inferred from multiple samples, observations: 2, rule: F2-template, support: 2, outOf: 2, findNumbers: [1, 2], presence: { seenIn: 2, of: 2 } }
      x-archaeologist:
        classification: observed
        indicator: Observed multiple times
        observations: 2
        findNumbers: [1, 2]
        endpoint: ep-2
        requests: 2
        observedHeaders:            # Accept, Content-Type, Authorization are ignored as OpenAPI parameters (A22)
          - name: Accept
            group: application
            classification: observed
            indicator: Observed multiple times
            observations: 2
            findNumbers: [1, 2]
            presence: { seenIn: 2, of: 2 }
            type: { value: string, classification: inferred, indicator: Inferred from multiple samples, observations: 2, rule: F4-type, support: 2, outOf: 2, findNumbers: [1, 2] }
      responses:
        "200":
          description: Observed 2 times.
          content:
            application/json:
              schema:
                type: object
                properties:
                  id:
                    type: integer
                    x-archaeologist: { classification: inferred, indicator: Inferred from multiple samples, observations: 2, rule: F6-type, support: 2, outOf: 2, findNumbers: [1, 2], presence: { present: 2, of: 2 } }
                  name: # as id, with type string
                  email:
                    type: string
                    x-archaeologist: { classification: inferred, indicator: Uncertain, observations: 1, rule: F6-type, support: 1, outOf: 1, findNumbers: [1], presence: { present: 1, of: 2 } }
                required: [id, name]
                x-archaeologist: { classification: inferred, indicator: Inferred from multiple samples, observations: 2, rule: F6-type, support: 2, outOf: 2, findNumbers: [1, 2] }
```

Shortened by hand (flow style, `name` elided); the goldens in `tests/golden/out/` are the
reference for the exact output.

The `Accept` header is reported under `x-archaeologist`, never as required (F4, A22); a header
such as `X-Request-Id` would be an ordinary `in: header` parameter with the same two claims. `ep-1` would carry "Authorization header
observed on 1 of 1 requests" in its description and no security scheme (A8).
