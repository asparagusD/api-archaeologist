# Test strategy

**Adopted in C8.6b:** `playwright-core` 1.65.1 (Apache-2.0, published 2026-11-13, about 14 MB
unpacked, no dependencies), a dev dependency only. It drives the Microsoft Edge installed on
the machine (`channel: "msedge"`, the WebView2 engine) and downloads no browser. `npm run e2e`
(`tools/e2e/smoke.ts`) is the first browser e2e: import, endpoint count, export; the fuller
`tests/e2e` journeys below grow from it in C9 and C10. `npm run shots` is the screenshot record.

What each test layer proves, the fixtures they share, which file covers every SPEC §9 test, the
exact pass conditions of gates G1–G7, and how performance is measured. ADR, A and T numbers refer
to `docs/adr/`, `docs/SPEC_AMENDMENTS.md` and `THREAT_MODEL.md`. Tools named here (Vitest,
fast-check, Playwright) are candidates; C2 adopts each with its version, licence and age check
(constraint 8). Facts used below were checked in context7: fast-check `fc.assert` takes `seed`,
`numRuns` (default 100) and `path` to replay a failure, and `@fast-check/vitest` offers
`test.prop`; Vitest's `toMatchFileSnapshot` compares against a named file, updates only with
`-u`/`--update`, and in CI (`CI` set) never writes snapshots and fails on any mismatch;
Playwright reports every request of a context through `browserContext.on('request')` and updates
screenshots only with `--update-snapshots`. Not checked: whether those request events include a
dedicated worker's requests (C2.4 checks; Chrome DevTools covers workers meanwhile).

## Layers

| Layer | Where | What it proves |
|---|---|---|
| Unit | `src/engine/**/*.test.ts` (no `node:*`, like the engine) | Each stage and rule does exactly what SPEC and the ADRs say, one rule per test, with its k-of-n support (evidence-integrity rule 7) |
| Property | `tests/property/*.test.ts`, fixed seeds, 1,000 runs in CI | Ingest never throws under random mutation of a valid HAR (it returns diagnostics); schema merge is associative and commutative on `TypeSummary` with `empty()` neutral, under the policy limits and under tiny limits (counts are not idempotent: merging a summary with itself doubles them; C6.2); normalization and every output are deterministic (the same file gives the same bytes on every run and in a fresh worker; schema summaries do not depend on sample order) |
| Golden | `tests/golden/*.test.ts` → `tests/golden/out/*` | Exports are byte-stable; changed only by `npm run golden:update`, whose diff is reviewed in the commit; CI never writes them |
| Canary leak | `tests/canary/*.test.ts` | No canary from `secrets-everywhere` appears in any worker message, export, diagnostic, thrown error, log call, snapshot or golden file, or clipboard write (I2, T6) |
| Contract | `tests/contract/protocol.test.ts`, driven through `src/worker/client.ts` (the only Worker constructor, rules.json) | Every `WorkerRequest` gets the documented response types; replies carry the session and request ids; stale replies are dropped; nothing but `SafeText`, numbers and `RevealedValue` crosses (DATA_MODEL protocol) |
| Configuration | `tests/config/*.test.ts` | The release CSP has no `http:`/`https:` origin and `connect-src` lists only IPC (A12); the capability files equal an allow-list (T14); `package.json` and `Cargo.toml` dependencies equal an allow-list with licences; no network API, `innerHTML`, `eval`, `console.` in `src/`; copy lint: UI strings and export templates contain none of "required" (except OpenAPI path parameters), "always", "must", "guarantee", "supports", "accepts" about the API (evidence-integrity rule 8) |
| Browser e2e | `tests/e2e/*.spec.ts` (Playwright, browser build) | Import → list → detail → reveal → export works by keyboard alone; zero network requests; hostile content renders as text; a second import shows nothing of the first |
| Screenshot review | `npm run shots` → `design/shots/` | Design quality and line grammar, reviewed with the design-review skill; screenshots are evidence, not assertions |
| Desktop check | tauri + windows-mcp (mcp-usage skill) | Window frame, native save dialog, UI Automation names, installer; run by the agent, never handed to the user; what cannot be automated is written as "not verified" in `docs/TEST_REPORT.md` |

## Fixture catalogue

Fixtures are built in code by `tests/fixtures/builder.ts` (a typed HAR builder), one module per
fixture under `tests/fixtures/`; no hand-edited JSON is committed. Canary values come from
`tests/fixtures/canaries.ts`: one distinct `CANARY-<place>-<n>` string per hiding place. As built
(C5.6): the builder is `tools/fixtures/harBuilder.ts`, and `tests/fixtures/secrets-everywhere.ts`
records its own canaries (no value contains another), a control value beside each and the field
key of each revealable one; `tests/helpers/canary.ts` runs the harness and accepts extra outputs.

| Fixture | Contains | Used by |
|---|---|---|
| `minimal` | One GET with a JSON 200 | unit smoke, contract, e2e smoke |
| `spec-examples` | Every example in SPEC §4: Feature 2 paths, Feature 4 parameters, Feature 6 one-object and two-sample bodies (A5 form), Feature 8 fragment | `normalize-path`, `params`, `emit`, golden |
| `messy` | Optional fields missing, `null`, wrong types (`method: 7`, `headers: {}`, `status: "200"`), sizes `-1` | `normalize`, property (seed corpus) |
| `malformed-entries` | Entries without request, method or URL; unparseable URL; `[null, 5]` entries; malformed JSON bodies; not-JSON file text with known line/column | `parse`, `normalize`, §9.1 |
| `secrets-everywhere` | A distinct canary in every place: each §5.2 header, query, URL in display, form field, nested JSON property, cookies, `Set-Cookie`, JWT-shaped and bearer-shaped values under innocent names, path segments normalized by N4, a one-off hex and a one-off base64url token in paths, a JWT in a path, userinfo, tokens in `Referer`, `Location` and `redirectURL`, `;jsessionid=` path parameters, base64 bodies; plus look-alikes that must stay visible: `tokenizer`, `passwordless`, long lower-case slugs | `redact-*`, `safe`, canary suite, golden (must show `[REDACTED]` / `REDACTED-<n>`) |
| `realistic-shapes` | Synthetic captures shaped like common REST conventions: numeric and ObjectId resources, nested resources, versioned paths, year segments, slugs, pagination cursors, polling with 10,000 distinct ids | `group` goldens (over- and under-merging), `view` paging, e2e |
| `hostile` | `__proto__`/`constructor` keys; 5,000-deep nesting in a body and in the file; brackets inside body strings; `<script>` and HTML bodies; control, zero-width and bidi characters in paths, names and values; one 50 MB body; 1 MB adversarial strings for regexes | `parse`, `summary`, `safe`, e2e hostile, config |
| `two-origins` | Same paths on `https://a`, `http://a`, `https://a:8443`, `https://b` | `group`, export host choice, e2e filters |
| `mixed-types` | string/integer, integer/number, object/null, arrays of mixed items, empty arrays, an array of objects in one body | `summary`, `emit`, §9.3 |
| `non-json` | HTML, plain text, form-encoded, XML, binary image, octet-stream, base64 JSON and base64 binary, no content type, body not captured | `classify-body`, §9.3, e2e states |
| `unsupported` | WebSocket upgrade (101) with `_webSocketMessages`, GraphQL POST, status 0, CORS preflight, static assets with `_resourceType` | `classify`, `group`, e2e hidden counts |
| `large-synthetic` | Generated at a requested size from a fixed seed with a seeded PRNG in the builder; realistic mix of the above; never committed | benchmarks, G1 size tests, e2e responsiveness |

## SPEC §9 coverage

| SPEC test | File |
|---|---|
| 9.1 valid HAR extracts every Feature 1 field | `src/engine/normalize.test.ts` |
| 9.1 not JSON → invalid HAR with line and column | `src/engine/parse.test.ts` |
| 9.1 no `log` / no `log.entries` → invalid HAR naming the part | `src/engine/parse.test.ts` |
| 9.1 zero entries → no endpoints state | `src/engine/normalize.test.ts`, `tests/e2e/states.spec.ts` |
| 9.1 missing optional fields import | `src/engine/normalize.test.ts` (`messy`) |
| 9.1 missing request/method/url or bad URL skipped with find number and reason | `src/engine/normalize.test.ts` |
| 9.1 no response kept and labelled | `src/engine/normalize.test.ts` |
| 9.1 malformed JSON body kept, labelled, no schema | `src/engine/classify-body.test.ts`, `src/engine/emit.test.ts` |
| 9.1 file above limit rejected naming it | `src/engine/read.test.ts`, `tests/e2e/states.spec.ts` |
| 9.2 every Feature 2 example | `src/engine/normalize-path.test.ts` |
| 9.2 methods, hosts, ports separate; query ignored; trailing slash kept | `src/engine/group.test.ts` |
| 9.2 `{id}` and `{id2}`; original paths kept | `src/engine/normalize-path.test.ts`, `src/engine/group.test.ts` |
| 9.2 search, method, host filters and sort, alone and combined | `src/state/filter.test.ts`, `tests/e2e/explorer.spec.ts` |
| 9.3 each of the 12 Feature 6 rules; both examples (A5 form) | `src/engine/emit.test.ts`, `src/engine/summary.test.ts` |
| 9.3 integer+number → number; string+integer → `oneOf`; `null` counts as present | `src/engine/emit.test.ts` |
| 9.3 depth, sample and array limits label and mark Uncertain | `src/engine/summary.test.ts` |
| 9.3 `userId` creates no reference | `src/engine/emit.test.ts` |
| 9.3 binary and non-JSON never parsed | `src/engine/classify-body.test.ts` |
| 9.3 each indicator under exactly its condition | `src/engine/evidence.test.ts` |
| 9.4 every name in every case variant; all locations; `tokenizer` not redacted | `src/engine/redact-names.test.ts` |
| 9.4 no export contains a redacted value by default | `tests/canary/exports.test.ts` |
| 9.4 reveal shows one value, not persisted; originals option off and reset | `src/ui/reveal.test.tsx`, `tests/e2e/reveal.spec.ts`, `src/engine/export/options.test.ts` |
| 9.5 JSON and YAML same document, both valid OpenAPI 3.1 | `tests/contract/openapiValid.test.ts`, `tests/golden/exports.test.ts` |
| 9.5 only observed hosts, endpoints, codes; no `securitySchemes`, `default`, invented bodies | `src/engine/export/openapi.test.ts` |
| 9.5 inferred items carry `x-archaeologist` | `src/engine/export/openapi.test.ts` |
| 9.5 Markdown skeleton and "nothing observed" | `src/engine/export/markdown.test.ts`, `tests/golden/exports.test.ts` |
| 9.5 control characters do not change structure | `src/engine/export/serialize.test.ts`, `src/engine/export/encode.test.ts`, `src/engine/export/markdown.test.ts` |
| 9.5 every exported item traces back to entries (C7.5) | `tests/contract/traceability.test.ts` |
| 9.5 several hosts need a choice; one origin exported | `src/engine/export/openapi.test.ts`, `tests/e2e/export.spec.ts` |
| 9.6 malformed, binary, large, deep import without crashing | `tests/property/ingest.test.ts`, `src/engine/parse.test.ts` (`hostile`) |
| 9.6 near the size limit without freezing | `tests/e2e/large.spec.ts` + benchmark |
| 9.6 HTML and script shown as text | `tests/e2e/hostile.spec.ts` |
| 9.6 no network requests; works offline | `tests/e2e/network.spec.ts`, `tests/config/csp.test.ts`, G7 desktop run |

## Gates

Every gate also requires `npm run verify` green, `npm run graph:check` clean, the canary suite
at zero hits for everything built so far, and the chunk's actual time recorded in
`docs/PROGRESS.md` (with any cut). G0 is the design gate of C1 (`G0_REVIEW.md`).

| Gate | Passes when |
|---|---|
| G1 ingest (C3) | Every §9.1 row passes; property ingest test passes 1,000 runs on the fixed seed and on three recorded extra seeds; every `hostile` file-level case returns a diagnostic, never an exception; the network request list is empty during import (Chrome DevTools); `supportedFileBytes` is measured and recorded in `docs/BENCHMARKS.md`; a forced out-of-memory leaves the app usable (ADR-0001); desktop check: the desktop build imports `minimal` by picker and by drop |
| G2 endpoints (C4) | Every §9.2 engine row passes; every Feature 2 example and the N4 cases (two hex segments, ULID look-alikes) give exactly the expected templates; normalization determinism property passes; every candidate keeps all original paths; `realistic-shapes` grouping goldens reviewed for over- and under-merging; 10,000-id polling stays within the `view.*` caps |
| G3 parameters + redaction (C5) | Every §9.4 engine row passes; the splitter cases of ADR-0007 pass; every `secrets-everywhere` canary is absent from all worker messages, diagnostics, errors and snapshots; every policy regex finishes on 1 MB adversarial strings within 50 ms |
| G4 schemas (C6) | Every §9.3 row passes; merge-law properties pass; every limit labels and marks Uncertain; `required` never comes from one body; every emitted schema is valid 2020-12 (Ajv strict) and accepts every sample used, arrays cut to `schema.maxArrayElements` by the test itself (out of scope: unexamined elements, bodies past `schema.maxSamples`) |
| G5 exports (C7) | Every §9.5 row passes; both OpenAPI files validate with the validator chosen in C7; JSON and YAML parse to deep-equal objects; goldens match; the injection fixture parses back to the golden structure; zero canaries in any export with default options; no two operations share an OpenAPI path key by accident (A20 collision test); desktop check: `save_export` shows the dialog on every export and writes the chosen file |
| G6 motion (C10) | review-animations verdict Approve; with reduced motion on, e2e shows no transform animation and no opacity animation longer than `--dur-crossfade` (ADR-0033); no animation implies work that is not happening (evidence-integrity rule 9); no long task over 50 ms caused by animation during an import trace |
| G7 release (C11) | All e2e specs pass; keyboard-only walk of every feature passes; accessibility snapshot has no unnamed control; performance budgets met or the gap recorded with a decision; config tests pass on the release build; the release build imports and exports with networking disabled; installer and window desktop check done; `docs/TEST_REPORT.md` lists every "not verified" item with its reason |

## Performance

Targets are those in `ARCHITECTURE.md` (Performance budgets). Measurement:

- `npm run bench` (C3) builds `large-synthetic` at 10, 50, 100, 200, 400 and 500 MB from the fixed
  seed and imports each in the browser build through Playwright, three runs, median recorded.
- Time to first list: from the import message to `ready`, measured in the page with
  `performance.now()` and printed by the benchmark, not by the app.
- Main-thread long tasks: a Chrome DevTools performance trace during import; budget is no task
  over 50 ms attributable to the app.
- Worker and page memory: Chrome DevTools heap snapshots in the browser build; WebView2 process
  memory from PowerShell (`Get-Process`) for the desktop build; the largest size that imports in
  all three runs on the reference machine sets `supportedFileBytes`.
- Filter latency, detail open and export time: Playwright timing around the user action, 2,000
  endpoints from `large-synthetic`.
- Every result goes into `docs/BENCHMARKS.md` with machine, build, date and seed.
