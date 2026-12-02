# Data model

Type sketches for the engine, the worker protocol and the view-models. They refine SPEC §8
(which allows refinement) and are not code; C3.1 writes the engine types in `src/engine/model/`
(`ids.ts`, `diagnostic.ts`, `entry.ts`, `claim.ts`). A-numbers
refer to `docs/SPEC_AMENDMENTS.md`, I-numbers to the invariants in `ARCHITECTURE.md`.

## Ids

```ts
type EntryId = number & { readonly __brand: "EntryId" };       // find number: position + 1 (A9)
type EndpointId = string & { readonly __brand: "EndpointId" }; // "ep-<n>", n after sorting
type SessionId = number & { readonly __brand: "SessionId" };   // from the client counter (C2.4 numbers kept)
type RequestId = number;                                       // per session, increasing
type ValueId = string & { readonly __brand: "ValueId" };       // "v-<n>", resolved in the worker
```

- `EntryId` is the find number so every fact traces to one HAR entry with no off-by-one (A9).
- `EndpointId` is opaque and assigned after sorting candidates by (origin, template, method), so
  it is deterministic (evidence-integrity rule 6) and carries no capture text.
- `SessionId` lets the client drop answers from a terminated worker (ARCHITECTURE, lifecycle).
- `ValueId` names one redacted value for reveal (A13) without saying what or where it is.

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
Derived fields come later from these: origin and path from `url` (C4.1, `Origin` below), body
kinds and the text table (C3.4, C6.1, `BodyRef` below).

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
- Body text lives once in a per-session text table inside the EvidenceStore; entries refer to it
  by `TextRef`, so the view, schemas and reveal share one copy.
- After normalization the worker drops: the file text, the parsed HAR root, `timings`, `cache`,
  other `_` fields, and the text of binary bodies (size and media type kept; F5 forbids decoding
  them for display). JSON bodies are parsed only while summarising, then released.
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
  // sensitivity marks come from the redaction stage (C5.4), not from this claim
}
interface CookieNameClaim { name: Claim<string>; presence: { seenIn: number; of: number } } // names only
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
  deep: number;                                                   // values beyond schema.maxDepth
  object?: { count: number; bodies: EntryId[];                    // distinct find numbers (A5)
             truncated: boolean; withheld: number;                // secret-shaped keys (ADR-0016)
             properties: Map<string, { present: number; summary: TypeSummary }> };  // sorted by name
  array?: { count: number; empty: number; partial: number; items?: TypeSummary };
}

// Limits are counts, not a set: `deep`, `partial` and `truncated` become limit-depth,
// limit-array-elements and limit-properties when emitted (C6.3). merge adds counts, unions find
// numbers and keeps maps sorted, so it is commutative and associative with empty() neutral; it is
// not idempotent (counts double). The property cap keeps the names first by UTF-16 code unit:
// top-k of a union equals top-k of the parts' top-ks, so kept names and counts are exact in any
// order. Secret-shaped keys are withheld before the cap. Memory is bounded by (body, path) pairs
// of the parsed bodies used, each within limits.maxBodyBytes.

interface SchemaClaim {
  direction: "request" | "response"; status?: number; mediaType: string;  // A2
  schema: SchemaNode;               // JSON Schema subset; every node has its own Provenance
  sampled: { observed: number; chosen: number; parsed: number };          // F6 limit, ADR-0019
}
```

As built in C6.3 (`src/engine/schema/emit.ts`), `SchemaClaim.schema` is a `SchemaNode` tree:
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
sketch below keeps the original names for the record.

| Function | Produces |
|---|---|
| `safeCaptureText(raw, marks)` | redacted, control and bidi characters made visible (untrusted-input rule 6) |
| `safeUrl(url, marks)` | URL with userinfo, sensitive query values, path parameters and opaque path segments redacted (§5.2, A20, ADR-0009); used for every URL-valued field |
| `safePath(path, marks)` | the path part alone, same rules; used for templates, search text and OpenAPI path keys |
| `safeJsonText(textRef, marks)` | re-indented captured tokens with sensitive values replaced (A15) |
| `` safeLiteral`...` `` | app-authored text; interpolations must be numbers or `SafeText` |

```ts
interface SessionSummary {        // C3.4 builds the value-free part (src/engine/har/evidenceStore.ts)
  entries: number; kept: number; skipped: number;
  diagnostics: DiagnosticGroup[];   // fatal, skipped, warning, info; then code; then field
  // added when safe.ts exists (C4, C5): fileName, harVersion, endpoints, hidden (A3), origins
}
interface DiagnosticGroup {         // one per (code, field): exact count, first find numbers
  code: DiagnosticCode; severity: Severity; field?: HarField; count: number;
  entryIds: EntryId[];              // ascending, at most ingest.findNumbersPerGroup
  detail?: Detail;                  // file-level groups only (no find numbers)
}
interface EndpointRow {
  id: EndpointId; method: SafeText; template: SafeText; origin: SafeText;
  requestCount: number; statuses: number[]; normalized: boolean;
  templateLevel: EvidenceLevel; trafficClass: string;
  searchText: SafeText[];            // deduplicated, capped at view.maxSearchPathsPerRow
  searchTruncated: boolean;          // true: the UI also asks the worker to search (below)
}
interface EndpointDetail {
  row: EndpointRow;
  originalUrls: SafeText[]; originalCount: number;   // first page; more via "originals"
  parameters: { location: string; name: SafeText; values: ValueView[]; browserManaged: boolean;
                type: string; typeEvidence: EvidenceView;            // inferred
                seenIn: number; of: number }[];                      // observed count
  bodies: { direction: string; status?: number; mediaType?: SafeText; state: string;
            text?: SafeText; schema?: SafeText; evidence?: EvidenceView }[];
  auth: { authorizationSeen: number; cookieSeen: number; of: number };  // A8
}
interface ValueView { text: SafeText; count: number; redacted: boolean; valueId?: ValueId }
interface EvidenceView {
  level: EvidenceLevel; kind: "observed" | "inferred"; rule?: string;
  support: number; outOf: number; limits: string[];
  entryIds: EntryId[]; entryCount: number;            // capped at view.maxEntryIdsPerView
  samples: ValueView[];
}
```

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
  | { type: "schemas"; endpointId: EndpointId }                      // C6.4, built on first request
  | { type: "originals"; endpointId: EndpointId; offset: number }   // paging (G0 review)
  | { type: "search"; text: string }                // app input, not capture text; matches originals
  | { type: "reveal"; valueId: ValueId }
  | { type: "export"; options: { origins?: string[]; formats: ExportFormat[];   // C7.4
      includeObservedValues?: boolean; includeHidden?: boolean } });          // origins: session keys

type WorkerResponse = Envelope & (
  | { type: "progress"; phase: Phase; done: number; total: number | null }
  | { type: "ready"; summary: SessionSummary }
  | { type: "invalid"; error: ReadErrorKind; diagnostic: Diagnostic }   // fatal (C3.4)
  | { type: "rows"; rows: EndpointRow[] }
  | { type: "detail"; detail: EndpointDetail }
  | { type: "schemas"; endpointId: EndpointId; groups: SchemaGroupView[] }  // C6.4 (below)
  | { type: "originalsPage"; endpointId: EndpointId; offset: number; total: number; urls: SafeText[] }
  | { type: "searchHits"; endpointIds: EndpointId[] }
  | { type: "revealed"; valueId: ValueId; value: RevealedValue }      // A13, the only raw value
  | { type: "exported"; bundle: ExportBundle }
  | { type: "failed"; diagnostic: Diagnostic });   // file-read-failed or internal-error

type Phase = "read" | "parse" | "normalize"        // C3.4: read bytes, parse (total null), entries k of n
           | "classify" | "group" | "parameters" | "schemas";
```

C3.4: the worker's validator checks every response exactly and rejects unknown keys, codes not
in the diagnostic table, a severity that does not match its code, and field names that are not
dotted HAR identifiers, so a message that could carry captured text is dropped, not shown.

Progress counts come from the loops doing the work (bytes read, entries normalized, endpoints
summarised); `total` is `null` where no honest total exists, and the UI then shows an
indeterminate state (evidence-integrity rule 9). There is no cancel message: a new import
terminates the worker. The UI store applies a reply only if its `sessionId` is current and its
`requestId` is the latest for that request type and target; `revealed` goes to the reveal
component's local state, never to the store (ADR-0008). `includeObservedValues` resets after every
export (A7). The §5.3 originals option (rejected unless observed values are on, reset after every
export) is not offered yet (C9.8); the validator rejects any unknown option key, so it cannot be
sent before it exists. An `exported` reply is checked exactly: file names in the portable
alphabet, fixed media types and formats, report rules and endpoint ids by pattern (C7.4).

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
| `limits.supportedFileBytes` | measured in C2.4 (spike), C3 and C11.2; 100 MB until then | The warn threshold (ADR-0003's `fileWarnBytes`): above it the import warns it may run out of memory and asks to continue (`file-above-supported`) | Only measured sizes are promised (constraint 8, A17) | ADR-0003 |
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
| `redact.urlFields` | request URL, `redirectURL`, and the headers `Referer`, `Location`, `Content-Location`, `Origin` | Values parsed as URLs: userinfo, query values, `;name=value` path parameters and opaque segments redacted | Tokens in redirect and referrer URLs (A20); the headers are policy `redact.urlHeaders`, and URLs in any other value are found in its text (ADR-0016, C5.4: `src/engine/redact/redact.ts`) | ADR-0009 |
| `redact.opaqueSegmentShapes` | the N4 shapes, plus base64url `^[A-Za-z0-9_-]{32,512}$` containing an upper-case letter, a lower-case letter and a digit | Literal path segments withheld as `REDACTED-<n>`, numbered per origin by distinct value | One-off tokens in paths (A20); slugs have no upper case | ADR-0009 |
| `redact.opaqueBase64urlMinLength`, `opaqueBase64urlMaxLength`, `jwt` | 32, 512; the `redact.valuePatterns` JWT pattern | Bounds of the base64url opaque shape and the JWT pattern, as policy entries; used by the CLI report from C4.5 | ADR-0009, ADR-0007 | ADR-0009 |
| `redact.opaqueMaxPadding`, `opaqueTestFileStem` | 2, true | Up to 2 trailing `=` or `%3D` after a base64url body; a file name's stem tested too, extension kept visible | Padded tokens printed in clear in a real capture (C4.G) | ADR-0014 |
| `redact.maxNameLength` | 256 | Longer names are redacted without splitting | Bounds splitter work on hostile keys | ADR-0007 |
| `redact.allCookies` | true | Every request and response cookie value is redacted | Session cookies have arbitrary names (`PHPSESSID`) | ADR-0007 |
| `redact.valuePatterns` | `jwt`: `^eyJ[A-Za-z0-9_-]{4,4096}\.[A-Za-z0-9_-]{4,8192}\.[A-Za-z0-9_-]{0,8192}$`; `bearer`: `^[Bb][Ee][Aa][Rr][Ee][Rr] [!-~]{8,4096}$` | Values redacted whatever their name | Anchored, bounded, no nested quantifiers (untrusted-input rule 5) | ADR-0007 |
| `redact.basic`, `keyPrefixes`, `keyPrefixMinTail`/`MaxTail`, `valueHexMinLength`/`MaxLength`, `placeholder` | `^[Bb][Aa][Ss][Ii][Cc] [A-Za-z0-9+/]{4,4096}={0,2}$`; Stripe, GitHub, GitLab, Slack, AWS and npm prefixes confirmed on vendor pages; 16, 512; 32, 512 (one case, a letter a–f and a digit); `[REDACTED]` | Detectors `basic`, `key-prefix`, `opaque-hex`, plus `opaque-base64url` (the ADR-0014 shape) on values (C5.4: `src/engine/redact/valuePatterns.ts`) | Identifiers (UUID, ULID, 24-hex) stay visible in values; placeholder from SPEC §5.2 | ADR-0016 |
| `bodies.binaryMediaPrefixes`, `binaryMediaTypes` | `image/`, `audio/`, `video/`, `font/`; `application/octet-stream` | `binary` kind: never decoded or parsed | SPEC F5 | C6.1 |
| `bodies.htmlMediaTypes`, `formMediaTypes` | `text/html`, `application/xhtml+xml`; `application/x-www-form-urlencoded`, `multipart/form-data` | `html` and `form` kinds, shown as text only | SPEC F5 | C6.1 |
| `bodies.textMediaPrefixes`, `textMediaTypes`, `textMediaSuffixes` | `text/`; form-encoded, `application/xml`, `application/javascript`, `application/xhtml+xml`; `+xml` | With the JSON family, the types decoded from base64 as strict UTF-8 | A4 | C6.1 |
| `bodies.sniffMediaTypes` | `text/plain` | Tried as JSON; an object or array is `json-sniffed` (inferred, Uncertain, still no schema) | Labels JSON mislabelled as text without claiming a schema | C6.1 |
| `classify.ruleOrder` | websocket, preflight, graphql, no-response, resource-api, json-response, json-request, resource-static, static-media, static-extension; none → `other` (`A3-default`) | First matching rule names the entry's inferred class | Every API signal before every static one, so an API call is never hidden | A3 (C4.2) |
| `classify.apiResourceTypes`, `jsonMediaTypes`, `jsonMediaSuffixes` | `xhr`, `fetch`; `application/json`, `text/json`; `+json` | `api` class | Script-issued requests and JSON bodies | A3 (C4.2) |
| `classify.staticResourceTypes`, `staticExtensions` | `document`, `stylesheet`, `script`, `image`, `font`, `media`, `manifest`, `texttrack`; `js`, `mjs`, `css`, `map`, images, fonts, audio and video extensions | `static-asset` class | A3 | A3 (C4.2) |
| `classify.staticMediaPrefixes` | `image/`, `font/`, `audio/`, `video/`, `text/css`, `text/javascript`, `application/javascript` | `static-asset` class, with `_resourceType` | A3 | A3 |
| `classify.graphqlPathSegments`, `graphqlMediaTypes` | `graphql`; `application/graphql` | `unsupported` class "GraphQL, not analysed per operation", also for a JSON body with a `query` string (within body limits) | SPEC §10 | A3 (C4.2) |
| `view.hiddenTrafficClasses` | `static-asset`, `preflight` | Hidden from the list by default behind a counted toggle; never deleted | A3 | A3 |
| `classify.browserManagedHeaders` | `accept-encoding`, `accept-language`, `user-agent`, `connection`, `host`, `referer`, `origin`, `dnt`, `priority`, `cache-control`, `pragma`, and names starting `sec-` | Header parameters labelled "set by the browser" (inferred) and collapsed in the UI; still reported and exported | Keeps API-specific headers visible (A21) | A21 |
| `ingest.normalizeProgressStep` | 1,000 | Normalize progress posted every this many entries and at the last | Message rate only; no claim depends on it | C3.4 |
| `ingest.findNumbersPerGroup` | 5 | Find numbers kept per diagnostic group in the session summary; counts stay exact | Display only | C3.4 |
| `view.maxSearchPathsPerRow` | 50 | Distinct original paths carried per row for UI search; beyond it the worker searches | Keeps `rows` small with 150,000 originals (G0 review) | ADR-0008 |
| `view.maxOriginalsPerPage` | 500 | Original URLs per `originalsPage` | Detail opens fast; all originals stay reachable (constraint 6) | ADR-0008 |
| `view.maxEntryIdsPerView` | 500 | Find numbers per `EvidenceView`; `entryCount` gives the total | Bounds message size | ADR-0008 |
| `view.maxSchemaNodes` | 2,000 | Schema tree nodes per body group in a `schemas` reply; the rest counted in `omittedNodes` | Bounds message size; the schema itself is unchanged | C6.4 |
| `reveal.autoHideSeconds` | 30 | A revealed value hides itself after this | §5.3 hides on leaving; a timer also covers a forgotten reveal (A13) | ADR-0008 |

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
{ id: 1, meta: { startedDateTime: "2026-12-01T10:00:00.000Z", time: 42 },
  request: { method: "GET", url: "https://api.example.test/users/12345",
    origin: { scheme: "https", host: "api.example.test", port: 443 }, path: "/users/12345",
    query: [], headers: [{ name: "Accept", lname: "accept", value: "application/json" }],
    cookies: [], body: { kind: "none" } },
  response: { status: 200, statusText: "", headers: [/* Content-Type */], cookies: [],
    body: { kind: "json", mediaType: "application/json",
            declaredMimeType: "application/json; charset=utf-8", size: 52, text: 0 } } }
```

Entry 3's request body is `{ kind: "json", mediaType: "application/json", text: 2 }`. Text
table: `0` → entry 1 response, `1` → entry 2 response, `2` → entry 3 request, `3` → entry 3
response. The file text and parsed root are released.

**classify**: all three are `api` (JSON response content type, no earlier rule), rule `A3-json-response`.
Sensitivity marks, all on entry 3: request header `authorization` (`redact.headerNames`),
request body `$.password` and response body `$.token` (`redact.nameTerms`). No value changes.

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

The `Authorization` value becomes `[REDACTED]` with `valueId: "v-1"` for a deliberate reveal.

**view**: the `EndpointRow` the UI receives for `ep-2`:

```json
{ "id": "ep-2", "method": "GET", "template": "/users/{id}", "origin": "https://api.example.test",
  "requestCount": 2, "statuses": [200], "normalized": true,
  "templateLevel": "Inferred from multiple samples", "trafficClass": "api",
  "searchText": ["/users/{id}", "/users/12345", "/users/67890"], "searchTruncated": false }
```

**export**: the OpenAPI fragment for `ep-2` with default options (no observed values, A7; one
server, A1):

```yaml
servers:
  - url: https://api.example.test
paths:
  /users/{id}:
    get:
      summary: GET /users/{id} (observed 2 times)
      description: Observed 2 times in this capture. Path segment 2 replaced by {id} (rule N2, inferred).
      parameters:
        - name: id
          in: path
          required: true
          schema: { type: integer }
          x-archaeologist: { classification: inferred, indicator: Inferred from multiple samples, observations: 2, rule: N2 }
      x-archaeologist:
        observedHeaders:            # Accept, Content-Type, Authorization are ignored as OpenAPI parameters (A22)
          - name: Accept
            presence: { classification: observed, indicator: Observed multiple times, seenIn: 2 of 2 }
            type: { value: string, classification: inferred, indicator: Inferred from multiple samples, observations: 2, rule: F4-type }
      responses:
        "200":
          description: Observed 2 times.
          content:
            application/json:
              schema:
                type: object
                properties:
                  id: { type: integer }
                  name: { type: string }
                  email:
                    type: string
                    x-archaeologist: { classification: inferred, indicator: Uncertain, observations: 1 }
                required: [id, name]
                x-archaeologist: { classification: inferred, indicator: Inferred from multiple samples, observations: 2 }
```

The `Accept` header is reported under `x-archaeologist`, never as required (F4, A22); a header
such as `X-Request-Id` would be an ordinary `in: header` parameter with the same two claims. `ep-1` would carry "Authorization header
observed on 1 of 1 requests" in its description and no security scheme (A8).
