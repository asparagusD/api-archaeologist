# Spec amendments

Amendments to `docs/SPEC.md` (CLAUDE.md: the spec as amended here is the source of truth).
Each one states what the spec says, what we propose, and why. Each status was
decided in C1.4 (decision-record skill): `accepted`, `changed` (the decided form is in the status)
or `dropped`, with the ADR that owns it. The proposal text is kept as written for the record.
Every number named here becomes a policy entry (`DATA_MODEL.md`), never a literal in code.
Each amendment also carries an `Implemented` line, checked in C11.4 against the code: yes,
partly (with what is missing) or no, with a file or test as evidence.

## A1 Group by origin, not host

- **Spec**: Feature 2 groups by (host, method, normalized path), host = hostname + port.
  Feature 8 exports one host; `servers` lists its observed scheme/host/port combinations.
- **Proposal**: the grouping key is (origin, method, template), origin = scheme + hostname +
  port, default ports made explicit (`https://a` = `https://a:443`). Export selection, the host
  filter and list rows use origin. Each export has exactly one server.
- **Why**: `http://a` and `https://a` can be different services; merging them is the stronger
  claim (constraint 2). One origin per export also keeps OpenAPI path keys from colliding.
- **Status**: accepted (ADR-0007): one document per origin; the host filter and rows show origins.
- **Implemented**: yes (C4, C7): group.ts groups by origin; openapi.test "builds one document per observed origin…"; golden two-origins.

## A2 Response schemas keyed by status code and content type

- **Spec**: §8 `responseSchemas: Record<number, JsonSchema>`; Feature 6 "for each status code".
- **Proposal**: key response bodies by (status, media type) and request bodies by media type;
  media type compared without parameters, lower-cased. OpenAPI `content` is already keyed so.
- **Why**: one status can return JSON and HTML (an error page); one schema per status would
  mix them or drop one (constraints 1, 6).
- **Status**: accepted (ADR-0006).
- **Implemented**: yes (C6): endpointSchemas.test "two content types under one status stay separate…".

## A3 Traffic classes as an inferred label

- **Spec**: silent; every entry with a valid request becomes an endpoint candidate.
- **Proposal**: each entry gets one inferred class with its rule id: `api` (default),
  `static-asset` (script, style, image, font, media or document by `_resourceType`, MIME type
  or extension), `preflight` (`OPTIONS` with `Access-Control-Request-Method`), `unsupported`
  (WebSocket upgrade or status 101; GraphQL by path or body shape; reported, never analysed,
  SPEC §10). Static assets and preflights are hidden from the list by default behind a counted
  toggle, excluded from exports by default with the count stated in the Overview and
  `info.description`, and never deleted from the capture.
- **Why**: a real capture is mostly assets; burying API calls under them hurts the core job,
  while deleting them would lose evidence (constraint 6). The label is inferred and visible.
- **Status**: accepted in C1.4 without an ADR: hiding is counted and reversible, deleting would break constraint 6; the classifier is a C4.2 detail, reversible by policy. Refined in C4.2: classes also `no-response` (status 0) and `other` (no rule matched, visible) instead of an `api` default; rule order in `policy.classify.ruleOrder` puts every API signal before every static one.
- **Implemented**: partly (C4.2, C7, C11.G): classes, hidden-by-default toggle and export exclusion with counts in x-archaeologist.omitted and in info.description ("Left out: …"). Unsupported endpoints are left out of every export, even with hidden classes included, and counted (`unsupported-class`); the app still lists them, counted under "unsupported" in the Traffic filter, with a notice that points there (rows carry no class mark; wording corrected in C11.8). Not done: their detail view still infers parameters and schemas like any endpoint (known limitation, ADR-0042).

## A4 HAR details the spec model omits

- **Spec**: Feature 1 and §8 list fields; Feature 5 treats any `base64` body as binary.
- **Proposal**:
  - `content.encoding: base64` with a JSON or text media type: decode as strict UTF-8 inside the
    worker (size limit applies after decoding) and label "decoded from base64 as captured";
    invalid UTF-8 or any other media type stays binary.
  - Form bodies: read `postData.params` (or parse `postData.text` for
    `application/x-www-form-urlencoded`) into observed form fields with Feature 4 typing;
    multipart file parts report name, file name presence and size only. OpenAPI carries the
    media type with no schema (Feature 5 stands) plus field names in `x-archaeologist`.
  - Query parameters come from parsing the URL, the observed request line; `queryString`
    disagreements raise a value-free diagnostic.
  - Status 0 or a missing response (Feature 1): counted in the request count, no status.
    OpenAPI `responses` is omitted if the C7 validator accepts that, else the operation is
    listed under a root `x-archaeologist` "no observed response" entry.
  - HAR sizes of `-1` mean unknown, never a size.
  - Chrome's `_resourceType` (and other `_` fields) are observed metadata used only by A3.
- **Why**: real Chrome and Firefox exports contain all of these; ignoring them either drops
  observed data or labels JSON as binary.
- **Status**: accepted (ADR-0004). Changed in one detail: a status other than 0 (no response) and outside the integers 100 to 599 makes the response status-unknown (diagnostic `status-out-of-range`) and is not grouped on.
- **Implemented**: partly (C3.3, C6.1, C7): base64 text decoding for schemas, query-string-mismatch, size -1, status-out-of-range and no-response counting are built. Missing: form fields as typed parameters with names in x-archaeologist, multipart file-part reporting, and decoded base64 bodies in the body view (shown as binary).

## A5 Required only with at least 2 samples

- **Spec**: Feature 6 rule 9 lists every always-present property; the one-object example has a
  `required` list from one sample; §9.3 tests that example exactly.
- **Proposal**: emit `required` only when the object was observed in at least
  `policy.schema.minSamplesForRequired` (2) samples; with fewer, omit it and record "present in
  1 of 1 samples". Amend the one-object example and its §9.3 test to match.
- **Why**: one sample cannot distinguish required from optional; omitting is the weaker claim.
- **Status**: changed (ADR-0006): `required` needs the object in at least 2 distinct bodies (entry ids), not 2 occurrences; one body holding an array of objects is one sample.
- **Implemented**: yes (C6.2): emit.ts withholds required below schema.minSamplesForRequired distinct bodies.

## A6 Path parameter names unique and safe within a template

- **Spec**: Feature 2 names placeholders `{id}`, `{id2}`, `{id3}` left to right.
- **Proposal**: keep the names; uniqueness is checked per template, not per document. Literal
  segments containing `{` or `}` are percent-encoded in templates and OpenAPI path keys so a
  captured path can never become a placeholder. No name is derived from neighbouring segments.
- **Why**: a captured `/a/{x}` must not turn into a parameter (constraint 3); `userId`-style
  naming would be an invented label (Feature 6, §10 relationship detection).
- **Status**: accepted (ADR-0005).
- **Implemented**: yes (C4.3): literal { and } become %7B/%7D in templates and path keys (normalizePaths.ts).

## A7 Exports carry structure by default; observed values are opt-in

- **Spec**: Feature 9 Observed Examples need at least one redacted example request and
  response; parameter tables show observed values; §5.3 opt-in covers secrets only.
- **Proposal**: by default exports contain schemas, type skeletons of example bodies
  (`"<string>"`, `0`, `true`), parameter names, types and counts, and original paths with query
  values redacted per §5.2. A separate option "Include observed values" (off by default, resets
  after each export) adds redacted example bodies and parameter values. The §5.3 secrets option
  stays separate and requires it.
- **Why**: bodies hold personal data no name list catches (emails, names, addresses); exports
  are what people share (constraint 4).
- **Status**: accepted (ADR-0007).
- **Implemented**: partly (C7, C9.8): observed values are opt-in and reset after each export. Missing: the separate §5.3 option to include original values (off by default, warning, resets), deferred in C10.7.

## A8 Authentication is reported, never modelled

- **Spec**: Feature 8 emits no `securitySchemes` or `security` and notes an observed
  `Authorization` header.
- **Proposal**: report "Authorization header observed on k of n requests" (and the same for
  `Cookie`) in the description and `x-archaeologist`; the scheme word (`Bearer`, `Basic`) is
  part of the redacted value and not reported.
- **Why**: k of n is a fact; a scheme is a model of the API's rules (constraint 1).
- **Status**: accepted (ADR-0007).
- **Implemented**: yes (C7): k-of-n Authorization and Cookie lines in openapi.ts and markdown.ts; no securitySchemes.

## A9 Entries identified by find number

- **Spec**: §8 `index` is the position in `log.entries`; CLAUDE.md uses a 1-based find number.
- **Proposal**: one identifier everywhere (UI, exports, diagnostics, tests): find number =
  0-based position + 1. Skipped entries keep theirs; nothing is renumbered.
- **Why**: one id avoids off-by-one tracing errors between UI, files and the HAR viewer.
- **Status**: accepted (ADR-0004).
- **Implemented**: yes (C3): ids.ts find number = position + 1; traceability.test.

## A10 The app also runs in a plain browser

- **Spec**: §3 Tauri shell; Feature 8 writes files only through a save dialog.
- **Proposal**: a browser build (Vite) runs the same UI and worker for development and tests;
  only the platform port differs. Its save adapter uses a Blob download, which the browser asks
  about. Releases are Tauri only.
- **Why**: Playwright, Chrome DevTools and e2e tests need a page they can drive; WebView2 is
  Chromium, so behaviour carries over (`ARCHITECTURE.md`, Ports and adapters).
- **Status**: accepted (ADR-0002).
- **Implemented**: yes (C2.4): platform/browser.ts Blob download behind the port; e2e runs on it.

## A11 N3 compares segments after N1 and N2

- **Spec**: Feature 2 N3 needs "all other segments identical", not saying before or after
  N1/N2.
- **Proposal**: compare after N1 and N2 are applied; N3 still applies to the last segment only.
- **Why**: `/orders/12345/items/1` and `/orders/67890/items/2` differ only in segments the
  spec already treats as identifiers; comparing raw would never normalize nested resources.
  Weaker alternative (raw comparison) recorded in C1.4.
- **Status**: accepted (ADR-0005), extended: the order is N1, N2, N4 (A19) compared after N1/N2, then N3 compared after all three, applied once.
- **Implemented**: yes (C4.3): normalizePaths.test "compares N3 siblings after N1, N2 and N4 (A11)".

## A12 CSP allows Tauri IPC only

- **Spec**: §5.1 "The app's content security policy must not allow outbound connections."
- **Proposal**: `connect-src` lists only Tauri's local IPC schemes (`ipc:`,
  `http://ipc.localhost`); no `http:`/`https:` origin, no `*`, in any directive.
- **Why**: Tauri 2 commands travel over these local schemes; without them the save dialog
  cannot work. They never leave the process (Tauri CSP docs, checked in C1.1).
- **Status**: accepted (ADR-0002): `save_export` travels over IPC, as do the custom title bar's window calls (ADR-0030).
- **Implemented**: yes (C2.2): release connect-src is ipc: http://ipc.localhost; tauri-conf.test "connects only to Tauri IPC".

## A13 Reveal moves one raw value to the UI

- **Spec**: §5.3 "Reveal original value" on a single value; §5.2 redaction before the UI.
- **Proposal**: a reveal is a worker request for one value by id; the answer is a
  `RevealedValue` held only in component state, dropped on endpoint change, never in the store,
  logs or exports. It is the only raw value that crosses the boundary.
- **Why**: the spec requires reveal; naming the single exception keeps the boundary checkable.
- **Status**: changed (ADR-0008): the revealed value lives only in the reveal component's local state, never in the store; it hides on selection or session change and after `reveal.autoHideSeconds`.
- **Implemented**: yes (C9): RevealValue component state only; RevealValue.test hold, auto-hide and blur cases.

## A14 Wider redaction than the name list

- **Spec**: §5.2 redacts four headers and eight parameter names; other headers are not covered.
- **Proposal**: apply the name list to header names too, extend it through the policy (for
  example `x-api-key`, `x-auth-token`, `x-csrf-token`, `client_secret`, `id_token`,
  `sessionid`), still whole-name matching; add value-pattern detectors (JWT shape, bearer
  prefix) that redact regardless of name. Every extra rule is listed in the Overview.
- **Why**: `X-API-Key` would otherwise be displayed and exported in clear (constraint 4).
  Over-redaction hides a value; under-redaction leaks one. Value patterns are safe-to-cut 6.
- **Status**: changed (ADR-0007): word matching replaces whole-name matching. Names are split ASCII-only on non-alphanumerics, lower-to-upper and letter-digit boundaries (acronym runs kept: `APIKey` -> `api`, `key`); a word or two adjacent words joined equal to a term redacts; names over 256 characters are redacted outright. A superset of SPEC 5.2 that still leaves `tokenizer` and `passwordless` alone (9.4). Every cookie value is redacted; `sid`, `passwd`, `pwd`, `otp`, `signature`, `credentials` are added; each redaction records its rule.
- **Implemented**: yes (C5.3): names.ts word matching; names.test splitter cases and tokenizer; rules listed in the Overview and export report.

## A15 Bodies are displayed from their captured text

- **Spec**: Feature 5 shows JSON bodies "formatted" with secrets redacted.
- **Proposal**: format by re-indenting the captured token stream, never by
  `JSON.stringify(JSON.parse(text))`; redaction replaces value tokens.
- **Why**: re-serializing changes what was observed: integers above 2^53 lose digits,
  `1.0` becomes `1`, duplicate keys collapse (constraint 1).
- **Status**: accepted in C1.4 without an ADR: it follows from constraint 1 and changes no output contract.
- **Implemented**: yes (C9.6a): jsonLines.ts re-indents the token stream; jsonLines.test.

## A16 Scalar literal grammar for parameter types

- **Spec**: Feature 4 "integer literal", "numeric", `true`/`false`.
- **Proposal**: integer = `-?(0|[1-9][0-9]*)`; number = the JSON number grammar; boolean =
  `true`/`false` in any case; anything else, including leading zeros (`007`), `+1`, ` 1`,
  `1e3` for integer, and the empty string, is `string`.
- **Why**: `007` is usually a code, not a number; widening to string is the weaker claim.
- **Status**: accepted in C1.4 without an ADR: the weaker typing (string) on any doubt follows constraint 2; reversible by policy.
- **Implemented**: yes (C5.1): inferScalarType.ts grammar; inferScalarType.test.

## A17 Supported size below the hard limit

- **Spec**: §5.4 rejects files over 500 MB; anything below must import without freezing.
- **Proposal**: keep the 500 MB rejection. Add a measured `policy.limits.supportedFileBytes`
  (set in C3 and C11.2 from benchmarks) below which import is guaranteed; above it the import
  may fail with a value-free "not enough memory" message, never a crash or freeze. D3 decides
  whether parsing streams.
- **Why**: reading 500 MB into one string and parsing it may need several GB (not yet
  measured); claiming support we have not run breaks constraint 8.
- **Status**: changed (ADR-0003): 500 MB stays the refusal limit; between the measured `supportedFileBytes` and 500 MB the file is read and the result carries a warning that it may run out of memory (nothing asks to continue); a renderer out-of-memory shows WebView2's error page, whose Refresh restores an empty app (ADR-0038).
- **Implemented**: yes, as amended by ADR-0038 (C3.2, C11.3): readCapture.ts refuse/warn; readCapture.test "file-above-supported"; out-of-memory recovery verified on the release exe (TEST_REPORT DT-12).

## A18 Caps on collections built from capture keys

- **Spec**: F6 caps depth, samples and array elements; objects and parameter values are uncapped.
- **Proposal**: at most `schema.maxProperties` (1,000) properties per object summary and
  `params.maxDistinctValues` (100) distinct values per parameter are kept; beyond them the
  summary is marked truncated (Uncertain, `limit-properties` / `limit-values`) while counts stay
  exact.
- **Why**: one hostile body with a million keys would otherwise exhaust worker memory
  (§5.4 "never crash"); the label keeps the omission visible (constraint 2).
- **Status**: accepted (ADR-0006).
- **Implemented**: yes (C5, C6.2): limit-properties in summary/emit, limit-values in extractParameters.

## A19 Long alphanumeric identifiers with sibling evidence (N4)

- **Spec**: Feature 2 keeps every segment outside N1-N3 literal, including any segment that
  mixes letters and digits.
- **Proposal**: a segment matching a ULID (`^[0-7][0-9A-HJKMNP-TV-Z]{25}$`) or hex of 24-128
  characters is normalized only when at least 2 distinct values occur in that position with
  origin, method and all other segments identical (after N1/N2). Never on one sample.
- **Why**: MongoDB- and ULID-keyed APIs would otherwise give one endpoint per resource; requiring
  sibling evidence keeps it a weaker claim than N1/N2 (constraint 2), originals are kept.
- **Status**: accepted (ADR-0005). Hyphen-less UUIDs fall under N4 and need two samples. Clarified by ADR-0013: other N4 positions compare as written, hex and ULID values never count together, and positions that only vary together stay apart.
- **Implemented**: yes (C4.4): normalizePaths.ts N4 sibling rule; tests for the two-hex case and hex beside ULID.

## A20 Secrets in URL paths, userinfo and URL-valued fields

- **Spec**: §5.2 redacts query parameters by name, including inside displayed URLs; it says
  nothing about path segments, userinfo or URL-valued headers.
- **Proposal**: in every URL-valued field (request URL, `redirectURL`, `Referer`, `Location`,
  `Content-Location`, `Origin`) userinfo becomes `REDACTED@`, value patterns run on every path
  segment, `;name=value` path parameters follow the name terms, and opaque literal segments
  (N4 shapes, or base64url of 32+ characters with upper case, lower case and a digit) are shown
  as `REDACTED-<n>`, numbered per origin by distinct value.
- **Why**: a one-off `/password-reset/<token>` would otherwise reach exports in clear
  (constraint 4); original paths stay visible in redacted form with a reveal (Features 2, 9).
- **Status**: accepted (ADR-0009, from the G0 review). Changed by ADR-0014 (C4.G): base64url tokens may end in up to two `=` or `%3D`, and a file name whose stem is opaque is shown as `REDACTED-<n>.<ext>`.
- **Implemented**: yes (C4.G, C5.4): safeUrl/safePathAndQuery with per-origin REDACTED-<n>, padding and file stems; report.test, safe.test.

## A21 Browser-managed headers are labelled

- **Spec**: Feature 4 reports every request header as a header parameter.
- **Proposal**: headers in `classify.browserManagedHeaders` (`user-agent`, `accept-encoding`,
  `sec-*`, ...) carry an inferred "set by the browser" label and are collapsed in the UI; they are
  still reported and exported.
- **Why**: browser noise would bury API-specific headers (G0 pre-mortem P4); labelling hides
  nothing and claims nothing about the API.
- **Status**: accepted in C1.G without an ADR: presentation only, reversible by policy.
- **Implemented**: yes (C5, C9.5): A21-header-group claim; HeadersTab groups standard headers; still exported.

## A22 Headers OpenAPI ignores as parameters

- **Spec**: Feature 4 and Feature 8 export header parameters.
- **Proposal**: `Accept`, `Content-Type` and `Authorization` are never emitted as `in: header`
  parameters; they are reported under the operation's `x-archaeologist.observedHeaders` with
  their presence and type claims (Authorization value redacted, A8).
- **Why**: OpenAPI states such parameter definitions "SHALL be ignored" (checked, context7,
  OpenAPI 3.2.1 Parameter Object; the same rule in 3.1 not checked separately), so emitting them
  would describe nothing.
- **Status**: accepted in C1.G without an ADR: follows from the target format.
- **Implemented**: yes (C7): Accept, Content-Type, Authorization (and Cookie) go to x-archaeologist.observedHeaders (openapiParts.ts).

## A23 Parameter types need a minimum number of entries

- **Spec**: Feature 4 types a parameter `integer`, `number` or `boolean` when every observed value
  fits; its example types `page=2`, seen in one request, as `integer`.
- **Proposal**: a type narrower than `string` also needs the values to come from at least
  `params.minSamplesForType` (2) distinct entries; otherwise the type is `string`, Uncertain,
  marked "narrower type withheld" (`limit-type-samples`) with its k of N. The example becomes
  `page`: `string`, Uncertain, 1 of 1, narrower type withheld. JSON body types (Feature 6) are
  unchanged.
- **Why**: query, path, header and form values are untyped text; an exported `type: integer` from
  one request is read by code generators that ignore the Uncertain label (constraint 2).
- **Status**: accepted (ADR-0015, C5.1).
- **Implemented**: yes (C5.1): inferScalarType.test "keeps a single observation as string, marked as a withheld narrower type".

## A24 Cookie names stay visible inside Cookie and Set-Cookie

- **Spec**: §5.2 redacts the values of the `Cookie` and `Set-Cookie` headers.
- **Proposal**: inside those headers each cookie's value becomes `[REDACTED]` while its name and
  the `Set-Cookie` attributes (`Path`, `Max-Age`, `HttpOnly`, ...) stay visible; a segment
  without `=` is hidden whole, and a secret-shaped cookie name is hidden too.
- **Why**: every value is still hidden (ADR-0007 redacts all cookies), and the names and
  attributes are what a reader needs to understand the session mechanism.
- **Status**: accepted (ADR-0016, C5.4).
- **Implemented**: yes (C5.4): redact.test cookie cases including "hides a cookie segment without = whole (A24)".
