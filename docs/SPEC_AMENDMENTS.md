# Spec amendments

Amendments to `docs/SPEC.md` (CLAUDE.md: the spec as amended here is the source of truth).
Each one states what the spec says, what we propose, and why. Status is `proposed` until
C1.4 decides it (decision-record skill); then `accepted` (with its ADR) or `rejected`.
Every number named here becomes a policy entry (`DATA_MODEL.md`), never a literal in code.

## A1 Group by origin, not host

- **Spec**: Feature 2 groups by (host, method, normalized path), host = hostname + port.
  Feature 8 exports one host; `servers` lists its observed scheme/host/port combinations.
- **Proposal**: the grouping key is (origin, method, template), origin = scheme + hostname +
  port, default ports made explicit (`https://a` = `https://a:443`). Export selection, the host
  filter and list rows use origin. Each export has exactly one server.
- **Why**: `http://a` and `https://a` can be different services; merging them is the stronger
  claim (constraint 2). One origin per export also keeps OpenAPI path keys from colliding.
- **Status**: proposed.

## A2 Response schemas keyed by status code and content type

- **Spec**: §8 `responseSchemas: Record<number, JsonSchema>`; Feature 6 "for each status code".
- **Proposal**: key response bodies by (status, media type) and request bodies by media type;
  media type compared without parameters, lower-cased. OpenAPI `content` is already keyed so.
- **Why**: one status can return JSON and HTML (an error page); one schema per status would
  mix them or drop one (constraints 1, 6).
- **Status**: proposed.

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
- **Status**: proposed.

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
- **Status**: proposed.

## A5 Required only with at least 2 samples

- **Spec**: Feature 6 rule 9 lists every always-present property; the one-object example has a
  `required` list from one sample; §9.3 tests that example exactly.
- **Proposal**: emit `required` only when the object was observed in at least
  `policy.schema.minSamplesForRequired` (2) samples; with fewer, omit it and record "present in
  1 of 1 samples". Amend the one-object example and its §9.3 test to match.
- **Why**: one sample cannot distinguish required from optional; omitting is the weaker claim.
- **Status**: proposed.

## A6 Path parameter names unique and safe within a template

- **Spec**: Feature 2 names placeholders `{id}`, `{id2}`, `{id3}` left to right.
- **Proposal**: keep the names; uniqueness is checked per template, not per document. Literal
  segments containing `{` or `}` are percent-encoded in templates and OpenAPI path keys so a
  captured path can never become a placeholder. No name is derived from neighbouring segments.
- **Why**: a captured `/a/{x}` must not turn into a parameter (constraint 3); `userId`-style
  naming would be an invented label (Feature 6, §10 relationship detection).
- **Status**: proposed.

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
- **Status**: proposed.

## A8 Authentication is reported, never modelled

- **Spec**: Feature 8 emits no `securitySchemes` or `security` and notes an observed
  `Authorization` header.
- **Proposal**: report "Authorization header observed on k of n requests" (and the same for
  `Cookie`) in the description and `x-archaeologist`; the scheme word (`Bearer`, `Basic`) is
  part of the redacted value and not reported.
- **Why**: k of n is a fact; a scheme is a model of the API's rules (constraint 1).
- **Status**: proposed.

## A9 Entries identified by find number

- **Spec**: §8 `index` is the position in `log.entries`; CLAUDE.md uses a 1-based find number.
- **Proposal**: one identifier everywhere (UI, exports, diagnostics, tests): find number =
  0-based position + 1. Skipped entries keep theirs; nothing is renumbered.
- **Why**: one id avoids off-by-one tracing errors between UI, files and the HAR viewer.
- **Status**: proposed.

## A10 The app also runs in a plain browser

- **Spec**: §3 Tauri shell; Feature 8 writes files only through a save dialog.
- **Proposal**: a browser build (Vite) runs the same UI and worker for development and tests;
  only the platform port differs. Its save adapter uses a Blob download, which the browser asks
  about. Releases are Tauri only.
- **Why**: Playwright, Chrome DevTools and e2e tests need a page they can drive; WebView2 is
  Chromium, so behaviour carries over (`ARCHITECTURE.md`, Ports and adapters).
- **Status**: proposed.

## A11 N3 compares segments after N1 and N2

- **Spec**: Feature 2 N3 needs "all other segments identical", not saying before or after
  N1/N2.
- **Proposal**: compare after N1 and N2 are applied; N3 still applies to the last segment only.
- **Why**: `/orders/12345/items/1` and `/orders/67890/items/2` differ only in segments the
  spec already treats as identifiers; comparing raw would never normalize nested resources.
  Weaker alternative (raw comparison) recorded in C1.4.
- **Status**: proposed.

## A12 CSP allows Tauri IPC only

- **Spec**: §5.1 "The app's content security policy must not allow outbound connections."
- **Proposal**: `connect-src` lists only Tauri's local IPC schemes (`ipc:`,
  `http://ipc.localhost`); no `http:`/`https:` origin, no `*`, in any directive.
- **Why**: Tauri 2 commands travel over these local schemes; without them the save dialog
  cannot work. They never leave the process (Tauri CSP docs, checked in C1.1).
- **Status**: proposed.

## A13 Reveal moves one raw value to the UI

- **Spec**: §5.3 "Reveal original value" on a single value; §5.2 redaction before the UI.
- **Proposal**: a reveal is a worker request for one value by id; the answer is a
  `RevealedValue` held only in component state, dropped on endpoint change, never in the store,
  logs or exports. It is the only raw value that crosses the boundary.
- **Why**: the spec requires reveal; naming the single exception keeps the boundary checkable.
- **Status**: proposed.

## A14 Wider redaction than the name list

- **Spec**: §5.2 redacts four headers and eight parameter names; other headers are not covered.
- **Proposal**: apply the name list to header names too, extend it through the policy (for
  example `x-api-key`, `x-auth-token`, `x-csrf-token`, `client_secret`, `id_token`,
  `sessionid`), still whole-name matching; add value-pattern detectors (JWT shape, bearer
  prefix) that redact regardless of name. Every extra rule is listed in the Overview.
- **Why**: `X-API-Key` would otherwise be displayed and exported in clear (constraint 4).
  Over-redaction hides a value; under-redaction leaks one. Value patterns are safe-to-cut 6.
- **Status**: proposed.

## A15 Bodies are displayed from their captured text

- **Spec**: Feature 5 shows JSON bodies "formatted" with secrets redacted.
- **Proposal**: format by re-indenting the captured token stream, never by
  `JSON.stringify(JSON.parse(text))`; redaction replaces value tokens.
- **Why**: re-serializing changes what was observed: integers above 2^53 lose digits,
  `1.0` becomes `1`, duplicate keys collapse (constraint 1).
- **Status**: proposed.

## A16 Scalar literal grammar for parameter types

- **Spec**: Feature 4 "integer literal", "numeric", `true`/`false`.
- **Proposal**: integer = `-?(0|[1-9][0-9]*)`; number = the JSON number grammar; boolean =
  `true`/`false` in any case; anything else, including leading zeros (`007`), `+1`, ` 1`,
  `1e3` for integer, and the empty string, is `string`.
- **Why**: `007` is usually a code, not a number; widening to string is the weaker claim.
- **Status**: proposed.

## A17 Supported size below the hard limit

- **Spec**: §5.4 rejects files over 500 MB; anything below must import without freezing.
- **Proposal**: keep the 500 MB rejection. Add a measured `policy.limits.supportedFileBytes`
  (set in C3 and C11.2 from benchmarks) below which import is guaranteed; above it the import
  may fail with a value-free "not enough memory" message, never a crash or freeze. D3 decides
  whether parsing streams.
- **Why**: reading 500 MB into one string and parsing it may need several GB (not yet
  measured); claiming support we have not run breaks constraint 8.
- **Status**: proposed.

## A18 Caps on collections built from capture keys

- **Spec**: F6 caps depth, samples and array elements; objects and parameter values are uncapped.
- **Proposal**: at most `schema.maxProperties` (1,000) properties per object summary and
  `params.maxDistinctValues` (100) distinct values per parameter are kept; beyond them the
  summary is marked truncated (Uncertain, `limit-properties` / `limit-values`) while counts stay
  exact.
- **Why**: one hostile body with a million keys would otherwise exhaust worker memory
  (§5.4 "never crash"); the label keeps the omission visible (constraint 2).
- **Status**: proposed.
