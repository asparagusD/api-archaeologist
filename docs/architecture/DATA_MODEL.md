# Data model

Type sketches for the engine, the worker protocol and the view-models. They refine SPEC §8
(which allows refinement) and are not code; C3 writes them as `src/engine/types.ts`. A-numbers
refer to `docs/SPEC_AMENDMENTS.md`, I-numbers to the invariants in `ARCHITECTURE.md`.

## Ids

```ts
type EntryId = number & { readonly __brand: "EntryId" };       // find number: position + 1 (A9)
type EndpointId = string & { readonly __brand: "EndpointId" }; // "ep-<n>", n after sorting
type SessionId = string & { readonly __brand: "SessionId" };   // "s-<n>", from the client counter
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
| fatal | `file-too-large`, `file-read-failed`, `not-json` (line, column), `missing-log`, `missing-entries`, `har-too-deep`, `out-of-memory`, `internal-error` |
| skipped | `entry-not-object`, `missing-request`, `missing-method`, `missing-url`, `unparseable-url` |
| warning | `malformed-json`, `body-too-large`, `body-too-deep`, `base64-invalid-utf8`, `query-string-mismatch`, `limit-samples`, `limit-array-elements`, `limit-depth`, `limit-properties`, `limit-values` |
| info | `version-not-1.2`, `no-response`, `body-not-captured`, `unsupported-traffic` |

## NormalizedEntry

```ts
interface Header { name: string; lname: string; value: string }  // lname: ASCII lower-case
interface NameValue { name: string; value: string }

interface NormalizedEntry {
  id: EntryId;
  meta: { startedDateTime?: string; time?: number; serverIPAddress?: string;
          pageref?: string; resourceType?: string };              // resourceType: Chrome _resourceType (A4)
  request: {
    method: string;                 // as observed; compared exactly, so "get" ≠ "GET"
    url: string; origin: Origin; path: string;                    // path as observed, still encoded
    query: NameValue[];             // parsed from the URL, in order (A4)
    headers: Header[]; cookies: NameValue[]; httpVersion?: string;
    headersSize?: number; bodySize?: number;                      // -1 in the HAR → absent (A4)
    body?: BodyRef; form?: NameValue[];                           // form: postData.params or parsed text (A4)
  };
  response?: {                      // absent for no response or status 0 (F1)
    status: number; statusText: string; headers: Header[]; cookies: NameValue[];
    redirectURL?: string; httpVersion?: string; headersSize?: number; bodySize?: number;
    body?: BodyRef;
  };
}

interface Origin { scheme: "http" | "https"; host: string; port: number }  // explicit port (A1)

interface BodyRef {
  kind: "json" | "malformed-json" | "text" | "binary" | "not-captured" | "too-large" | "too-deep" | "none";
  mediaType?: string;               // essence, lower-cased, parameters dropped (A2)
  declaredMimeType?: string;        // as observed, for display
  size?: number;                    // bytes, when known
  text?: TextRef;                   // index into the session's text table; absent for binary
  decodedFromBase64?: boolean;      // A4
}
```

- Optional means "absent in the HAR", never an empty default, so absence stays visible (F1).
- Header names are compared by `lname` (F1 case-insensitivity); `name` keeps the first observed
  spelling for display (F4).
- Body text lives once in a per-session text table inside the EvidenceStore; entries refer to it
  by `TextRef`, so the view, schemas and reveal share one copy.
- After normalization the worker drops: the file text, the parsed HAR root, `timings`, `cache`,
  other `_` fields, and the text of binary bodies (size and media type kept; F5 forbids decoding
  them for display). JSON bodies are parsed only while summarising, then released.
- Capture-keyed maps are `Map`s, never plain objects (untrusted-input rule 3).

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
  template: Claim<Segment[]>;                              // observed if all literal, else inferred
  originalPaths: Map<string, EntryId[]>;                   // every path kept (F2, constraint 6)
  entryIds: EntryId[];
  trafficClass: Claim<"api" | "static-asset" | "preflight" | "unsupported">;  // inferred (A3)
}
type Segment = { kind: "literal"; text: string }
             | { kind: "param"; name: string; rule: "N1" | "N2" | "N3" };  // id, id2 ... (A6)

interface ParameterClaim {
  name: string;                                            // first observed spelling
  location: "path" | "query" | "header" | "form";          // form: A4
  values: Map<string, EntryId[]>;                          // raw, worker only; capped (policy)
  type: Claim<"integer" | "number" | "boolean" | "string">; // A16 grammar
  presence: { seenIn: number; of: number };                // observed count, "seen in all" = equal
  sensitive: boolean;                                      // from classify marks
}
```

`TypeSummary` is what schemas are emitted from. It stores counts, never values, so a secret's
type can be used without keeping its content (§5.2):

```ts
interface TypeSummary {
  samples: number; entryIds: EntryId[];
  counts: { null: number; boolean: number; integer: number; number: number; string: number };
  object?: { count: number; truncated: boolean;
             properties: Map<string, { present: number; summary: TypeSummary }> };
  array?: { count: number; empty: number; partial: boolean; items?: TypeSummary };
  limits: Set<LimitCode>;
}

interface SchemaClaim {
  direction: "request" | "response"; status?: number; mediaType: string;  // A2
  schema: SchemaNode;               // JSON Schema subset; every node has its own Provenance
  sampled: { used: number; observed: number };                            // F6 sample limit
}
```

Emitting follows F6: integer + number gives `number`; any other mix gives `oneOf` with
`conflict: true`; a property is required when `present === object.count` and
`object.count >= minSamplesForRequired` (A5); an array seen only empty has no `items`.

## Safe data

```ts
declare const safe: unique symbol;
type SafeText = string & { readonly [safe]: true };
declare const revealed: unique symbol;
type RevealedValue = string & { readonly [revealed]: true };
```

Only `src/engine/safe.ts` creates `SafeText`:

| Function | Produces |
|---|---|
| `safeCaptureText(raw, marks)` | redacted, control and bidi characters made visible (untrusted-input rule 6) |
| `safeUrl(url, marks)` | URL with sensitive query values replaced by `[REDACTED]` (§5.2) |
| `safeJsonText(textRef, marks)` | re-indented captured tokens with sensitive values replaced (A15) |
| `` safeLiteral`...` `` | app-authored text; interpolations must be numbers or `SafeText` |

```ts
interface SessionSummary {
  sessionId: SessionId; fileName: SafeText; harVersion: SafeText; versionNotice: boolean;
  entries: number; skipped: number; endpoints: number;
  hidden: Record<"static-asset" | "preflight" | "unsupported", number>;   // A3
  origins: SafeText[]; diagnostics: Diagnostic[];
}
interface EndpointRow {
  id: EndpointId; method: SafeText; template: SafeText; origin: SafeText;
  requestCount: number; statuses: number[]; normalized: boolean;
  templateLevel: EvidenceLevel; trafficClass: string; searchText: SafeText[];
}
interface EndpointDetail {
  row: EndpointRow; originalUrls: SafeText[];
  parameters: { location: string; name: SafeText; type: string; values: ValueView[];
                seenIn: number; of: number; evidence: EvidenceView }[];
  bodies: { direction: string; status?: number; mediaType?: SafeText; state: string;
            text?: SafeText; schema?: SafeText; evidence?: EvidenceView }[];
  auth: { authorizationSeen: number; cookieSeen: number; of: number };  // A8
}
interface ValueView { text: SafeText; count: number; redacted: boolean; valueId?: ValueId }
interface EvidenceView {
  level: EvidenceLevel; kind: "observed" | "inferred"; rule?: string;
  support: number; outOf: number; entryIds: EntryId[]; samples: ValueView[]; limits: string[];
}
```

The UI cannot express "show a raw value": every capture-derived field in these types is
`SafeText`, the UI imports engine types only (layer rule 3) so it cannot call `safe.ts`, and
the one raw type, `RevealedValue`, appears only in the reveal answer and is accepted only by the
reveal component. A cast (`as SafeText`) would bypass the brand; C2.3 adds a lint rule banning
it outside `safe.ts`, and the canary harness (G3) catches anything that slips through (I2).

## Worker protocol

```ts
type Envelope = { sessionId: SessionId; requestId: RequestId };

type WorkerRequest = Envelope & (
  | { type: "import"; file: File }
  | { type: "list" }
  | { type: "detail"; endpointId: EndpointId }
  | { type: "reveal"; valueId: ValueId }
  | { type: "export"; origin: SafeText; formats: ("openapi-json" | "openapi-yaml" | "markdown")[];
      includeObservedValues: boolean; includeOriginals: boolean; includeHidden: boolean });

type WorkerResponse = Envelope & (
  | { type: "progress"; phase: Phase; done: number; total: number | null }
  | { type: "ready"; summary: SessionSummary }
  | { type: "invalid"; diagnostic: Diagnostic }
  | { type: "rows"; rows: EndpointRow[] }
  | { type: "detail"; detail: EndpointDetail }
  | { type: "revealed"; valueId: ValueId; value: RevealedValue }      // A13, the only raw value
  | { type: "exported"; bundle: ExportBundle }
  | { type: "failed"; diagnostic: Diagnostic });

type Phase = "read" | "validate" | "normalize" | "classify" | "group"
           | "parameters" | "schemas";
```

Progress counts come from the loops doing the work (bytes read, entries normalized, endpoints
summarised); `total` is `null` where no honest total exists, and the UI then shows an
indeterminate state (evidence-integrity rule 9). There is no cancel message: a new import
terminates the worker. `includeOriginals` is rejected unless `includeObservedValues` is set
(A7) and resets after every export (§5.3).

## Export bundle

```ts
interface ExportBundle {
  files: { name: string; mediaType: string; text: ExportText }[];   // app-chosen names only
  report: {
    redacted: { location: string; name: SafeText; count: number }[];
    omitted: { what: "hidden-class" | "observed-values" | "no-response" | "binary-body"; count: number }[];
    sampled: { endpointId: EndpointId; used: number; observed: number }[];
    options: { includeObservedValues: boolean; includeOriginals: boolean; includeHidden: boolean };
  };
}
```

`ExportText` is a brand produced only by the JSON, YAML and Markdown encoders (untrusted-input
rule 8). The report is shown before saving, so the user sees what was redacted, left out or
sampled.
