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
