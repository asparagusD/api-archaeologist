# Test strategy

**Adopted in C8.6b:** `playwright-core` 1.65.1 (Apache-2.0, published 2026-11-13, about 14 MB
unpacked, no dependencies), a dev dependency only. It drives the Microsoft Edge installed on
the machine (`channel: "msedge"`, the WebView2 engine) and downloads no browser. `npm run e2e`
(`tools/e2e/e2e.ts`, C9.9b) runs scenarios E2E-01 to E2E-14 against the production build under
the release CSP. `npm run shots` is the screenshot record.

What each test layer proves, the fixtures they share, which file covers every SPEC §9 test, the
exact pass conditions of gates G1–G7, and how performance is measured. ADR, A and T numbers refer
to `docs/adr/`, `docs/SPEC_AMENDMENTS.md` and `THREAT_MODEL.md`. Tools in use (dev dependencies,
`package.json`): Vitest 5.1 with jsdom and Testing Library, fast-check 4.10 (`fc.assert` with a
fixed `seed` and `numRuns`), playwright-core 1.65 driving Edge, axe-core, Ajv and the OpenAPI
validator (tests only, ADR-0018, ADR-0021). Goldens are compared byte for byte by
`tests/golden/exports.test.ts`; there are no snapshot files. Playwright reports every request of
a context through `browserContext.on('request')`; not checked: whether those events include a
dedicated worker's requests (Chrome DevTools covers workers).

## Layers

| Layer | Where | What it proves |
|---|---|---|
| Unit | `src/engine/**/*.test.ts` (no `node:*`, like the engine); `src/worker`, `src/platform` (Vitest node project) | Each stage and rule does exactly what SPEC and the ADRs say, one rule per test, with its k-of-n support (evidence-integrity rule 7) |
| Component | `src/ui/**`, `src/state/**`, `src/motion/**` `*.test.tsx` (Vitest jsdom project, Testing Library) | Each screen and state renders Safe data as text; keyboard paths; store stale-reply and reveal rules |
| Rust | `src-tauri/src/lib.rs` tests (`npm run test:rust`) | `save_export` accepts only engine-made file names; the app identity |
| Property | `tests/property/*.test.ts` (`normalizeEntry`, `normalizePaths`, `summary`, `emitSoundness`), one fixed seed per file, 1,000 runs on every run | Normalizing never throws under random mutation of a valid HAR (one entry or one skip); path templates are deterministic and order-free; schema merge is associative and commutative on `TypeSummary` with `empty()` neutral, under the policy limits and under tiny limits (counts are not idempotent: merging a summary with itself doubles them; C6.2); every emitted schema accepts every examined sample |
| Golden | `tests/golden/exports.test.ts` → `tests/golden/out/<fixture>/` (`minimal`, `spec-examples`, `two-origins`, `mixed-types`) | Exports are byte-stable; changed only by `npm run golden:update`, whose diff is reviewed in the commit; CI never writes them |
| Canary leak | `tests/canary/*.test.ts` with `tests/helpers/canary.ts`; `src/worker/sessions.test.ts` | No canary from `secrets-everywhere` appears in any worker reply (every view, every strata page, every entry's evidence), in any `console` call, or in any export file or report with or without observed values; every control value stays visible; each reveal returns exactly its own field; no canary of one capture reaches the next session (I2, T6, T10). Not scanned: thrown errors and clipboard writes (no snapshot files exist; THREAT_MODEL T6) |
| Contract | `tests/contract/*.test.ts`: `protocol` (drives `src/worker/handler.ts`), `views`, `exports`, `openapiValid`, `traceability`; stale replies in `src/worker/client.test.ts`, `sessions.test.ts` | Every `WorkerRequest` gets the documented response types with its session and request ids; every message passes the exact validator; stale replies are dropped; both OpenAPI files validate; every exported item traces to find numbers |
| Configuration | `tests/config/*.test.ts` | The release CSP has no `http:`/`https:` origin and `connect-src` lists only IPC (A12, `tauri-conf.test.ts`); capabilities and app commands equal an allow-list (T14, `capabilities.test.ts`); `package.json` runtime dependencies and `Cargo.toml` crates equal an allow-list, pinned (`dependencies.test.ts`); fonts bundled, tokens, motion, storage (one theme key) and MCP config rules. No network API, markup sink, `eval` or `console` in `src/`: ESLint (`eslint.config.js`). Copy lint on exports only (none of "required" outside OpenAPI keywords, "always", "must", "guarantee", "supports", "accepts"): `src/engine/export/markdown.test.ts`, `openapi.test.ts`; not built in v0.1.0: the same lint over UI strings |
| Fixtures | `tests/fixtures/fixtures.test.ts`, `ingest.test.ts` | Each committed `.har` equals its builder's output; each fixture yields exactly its predicted diagnostics (`predictions.ts`) |
| Tools | `tests/tools/*.test.ts`, including `repoGraph.test.ts` (C11.4: the repo-graph builder's HTML, CSS and folder edges) | The CLI, HAR builder, large-synthetic generator, audit gate, step runner, shots manifest, desktop launcher and repo-graph builder behave as documented |
| Dependency audit | `npm run audit` (`tools/audit/audit.ts`, run in CI before `verify`; it needs the registry, so it is not part of the offline `npm run verify`) | Any `npm audit` advisory fails unless an exception names it, its allowed dependents and an expiry date, after which it fails again (T12, ADR-0010) |
| Browser e2e | `tools/e2e/e2e.ts` (`npm run e2e`): playwright-core, Edge, production build under the release CSP; E2E-01 to E2E-14 | Every import state (empty, not JSON, no log or entries, zero entries, skipped entries); main flow and reveal by keyboard alone; search, filters and sort; unsupported traffic; the Key; hostile content renders as text; default export holds no canary; no request leaves 127.0.0.1 in any scenario (E2E-13); axe and named controls on every screen in both themes (E2E-14). A second import sharing nothing is checked by `npm run bench` and `src/worker/sessions.test.ts`, not by e2e |
| Benchmarks | `npm run bench` (`tools/bench/bench.ts`) | Import, interaction and reliability numbers for `docs/BENCHMARKS.md`; not pass/fail |
| Screenshot review | `npm run shots` → `design/shots/` | Design quality and line grammar, reviewed with the design-review skill; screenshots are evidence, not assertions |
| Desktop check | `npm run tauri:dev:cdp` or `desktop:cdp` (release exe), webview-cdp (ADR-0011) and windows-mcp (mcp-usage skill) | Window frame, native save dialog, UI Automation names, real keys during import, installer; run by the agent, never handed to the user; what cannot be automated is written as "not verified" in `docs/TEST_REPORT.md` |

## Fixture catalogue

Fixtures are built in code by `tools/fixtures/harBuilder.ts` (a typed HAR builder), one module
per fixture under `tests/fixtures/`, registered in `tests/fixtures/index.ts`. `npm run fixtures`
writes each as a committed `tests/fixtures/<name>.har` (generated, never edited by hand;
`fixtures.test.ts` fails on drift). `tests/fixtures/secrets-everywhere.ts` records its own
canaries (one distinct `CANARY-<place>-<n>` per hiding place, no value containing another), a
control value beside each and the field key of each revealable one; `tests/helpers/canary.ts`
runs the harness and accepts extra outputs.

| Fixture | Contains | Used by |
|---|---|---|
| `minimal` | One GET with a JSON 200 | contract, golden, e2e |
| `spec-examples` | Every example in SPEC §4: Feature 2 paths, Feature 4 parameters, Feature 6 one-object and two-sample bodies (A5 form), Feature 8 fragment | `group.test.ts`, golden |
| `messy` | Optional fields missing, `null`, wrong types (`method: 7`, `headers: {}`, `status: "200"`), sizes `-1` | `normalizeEntry.fixtures.test.ts`, `ingest.test.ts` |
| `malformed-entries` | Entries without request, method or URL; unparseable URL; `[null, 5]` entries; malformed JSON bodies; not-JSON file text with known line/column | `normalizeEntry.fixtures.test.ts`, `protocol.test.ts`, E2E-05 |
| `secrets-everywhere` | A distinct canary in every place: each §5.2 header, query, URL in display, form field, nested JSON property, cookies, `Set-Cookie`, JWT-shaped and bearer-shaped values under innocent names, path segments normalized by N4, a one-off hex and a one-off base64url token in paths, a JWT in a path, userinfo, tokens in `Referer`, `Location` and `redirectURL`, `;jsessionid=` path parameters, base64 bodies; plus look-alikes that must stay visible: `tokenizer`, `passwordless`, long lower-case slugs | `tests/canary/*`, `redact.test.ts`, E2E-08, E2E-12 (not a golden) |
| `realistic-shapes` | Not built in v0.1.0 (planned at G0: REST-shaped captures, polling with 10,000 distinct ids; deferred from C4 to C7, never added). Grouping is covered by `spec-examples`, `two-origins` and unit cases in `normalizePaths.test.ts`, `group.test.ts` | — |
| `hostile` | `__proto__`/`constructor`/`prototype` keys at creator, entry and request level and as header, query and form names; a 5,000-deep bracket run and `<script>` markup inside body strings; control and bidi characters in a path and header values. File-level 5,000-deep nesting is in `readCapture.test.ts`; the 50 MB body is left to `large-synthetic`; adversarial regex strings (100,000 characters) are in `valuePatterns.test.ts` | `ingest.test.ts`, `safe`, E2E-11 |
| `two-origins` | Same paths on `https://a`, `http://a`, `https://a:8443`, `https://b` | `group.test.ts`, golden, E2E-07 |
| `mixed-types` | string/integer, integer/number, object/null, arrays of mixed items, empty arrays, an array of objects in one body | `summary`, `emit`, golden |
| `non-json` | Not built in v0.1.0 as a fixture: body kinds are built inline in `src/engine/schema/classifyBody.test.ts` | — |
| `unsupported` | Not built in v0.1.0 as a fixture: traffic classes are built inline in `trafficClass.test.ts`; E2E-09 builds its WebSocket and GraphQL capture in `tools/e2e/e2e.ts` | — |
| `large-synthetic` | Generated at a requested size from a fixed seed (`tools/fixtures/largeSynthetic.ts`, `npm run fixtures:large -- <MB> <seed>`, written to `.cache/fixtures/`); realistic mix; never committed | benchmarks, G1 size tests |

## SPEC §9 coverage

| SPEC test | File |
|---|---|
| 9.1 valid HAR extracts every Feature 1 field | `src/engine/har/readCapture.test.ts`, `src/engine/har/normalizeEntry.test.ts` |
| 9.1 not JSON → invalid HAR with line and column | `src/engine/har/readCapture.test.ts`, E2E-02 |
| 9.1 no `log` / no `log.entries` → invalid HAR naming the part | `src/engine/har/readCapture.test.ts`, E2E-03 |
| 9.1 zero entries → no endpoints state | `src/ui/App.test.tsx`, E2E-04 |
| 9.1 missing optional fields import | `src/engine/har/normalizeEntry.test.ts`, `normalizeEntry.fixtures.test.ts` (`messy`) |
| 9.1 missing request/method/url or bad URL skipped with find number and reason | `src/engine/har/normalizeEntry.fixtures.test.ts`, E2E-05 |
| 9.1 no response kept and labelled | `src/engine/har/normalizeEntry.test.ts` |
| 9.1 malformed JSON body kept, labelled, no schema | `src/engine/schema/classifyBody.test.ts`, `endpointSchemas.test.ts`, `src/ui/body/MessageTab.test.tsx` |
| 9.1 file above limit rejected naming it | `src/engine/har/readCapture.test.ts`, `tests/contract/protocol.test.ts` |
| 9.2 every Feature 2 example | `src/engine/endpoints/group.test.ts` (`spec-examples`) |
| 9.2 methods, hosts, ports separate; query ignored; trailing slash kept | `src/engine/endpoints/group.test.ts`, `normalizePaths.test.ts` |
| 9.2 `{id}` and `{id2}`; original paths kept | `src/engine/endpoints/normalizePaths.test.ts` |
| 9.2 search, method, host filters and sort, alone and combined | `src/state/selectors.test.ts`, E2E-07 |
| 9.3 each of the 12 Feature 6 rules; both examples (A5 form) | `src/engine/schema/emit.test.ts` |
| 9.3 integer+number → number; string+integer → `oneOf`; `null` counts as present | `src/engine/schema/emit.test.ts` |
| 9.3 depth, sample and array limits label and mark Uncertain | `src/engine/schema/emit.test.ts`, `endpointSchemas.test.ts` |
| 9.3 `userId` creates no reference | `src/engine/schema/emit.test.ts` |
| 9.3 binary and non-JSON never parsed | `src/engine/schema/classifyBody.test.ts` |
| 9.3 each indicator under exactly its condition | `src/engine/model/claim.test.ts`, `src/ui/key/Key.test.tsx`, E2E-10 |
| 9.4 every name in every case variant; all locations; `tokenizer` not redacted | `src/engine/redact/names.test.ts`, `redact.test.ts`, `redactJson.test.ts`, `tests/canary/views.test.ts` |
| 9.4 no export contains a redacted value by default | `tests/canary/exports.test.ts`, E2E-12 |
| 9.4 reveal shows one value, not persisted; example values off and reset (originals option not built in v0.1.0) | `src/ui/reveal/RevealValue.test.tsx`, `revealer.test.ts`, E2E-08, `src/ui/export/ExportDialog.test.tsx` |
| 9.5 JSON and YAML same document, both valid OpenAPI 3.1 | `tests/contract/openapiValid.test.ts`, `src/engine/export/serialize.test.ts`, `tests/golden/exports.test.ts` |
| 9.5 only observed hosts, endpoints, codes; no `securitySchemes`, `default`, invented bodies | `src/engine/export/openapi.test.ts`, `tests/contract/traceability.test.ts` |
| 9.5 inferred items carry `x-archaeologist` | `src/engine/export/openapi.test.ts`, `tests/contract/traceability.test.ts` |
| 9.5 Markdown skeleton and "nothing observed" | `src/engine/export/markdown.test.ts`, `tests/golden/exports.test.ts` |
| 9.5 control characters do not change structure | `src/engine/export/serialize.test.ts`, `encode.test.ts`, `markdown.test.ts` |
| 9.5 every exported item traces back to entries (C7.5) | `tests/contract/traceability.test.ts` |
| 9.5 several hosts need a choice; one origin exported | `src/ui/export/ExportDialog.test.tsx`, `src/engine/export/bundle.test.ts`, E2E-06 |
| 9.6 malformed, binary, large, deep import without crashing | `tests/property/normalizeEntry.test.ts`, `tests/fixtures/ingest.test.ts` (`hostile`) |
| 9.6 near the size limit without freezing | `npm run bench` and traces up to 150 MB (BENCHMARKS C11.2); 400–500 MB not traced |
| 9.6 HTML and script shown as text | E2E-11, `src/ui/body/MessageTab.test.tsx` |
| 9.6 no network requests; works offline | E2E-13, `tests/config/tauri-conf.test.ts`, desktop DT-11 |

## Gates

Every gate also requires `npm run verify` green, `npm run graph:check` clean, the canary suite
at zero hits for everything built so far, and the chunk's actual time recorded in
`docs/PROGRESS.md` (with any cut). G0 is the design gate of C1 (`G0_REVIEW.md`).

| Gate | Passes when |
|---|---|
| G1 ingest (C3) | Every §9.1 row passes; property ingest test passes 1,000 runs on the fixed seed and on three recorded extra seeds; every `hostile` file-level case returns a diagnostic, never an exception; the network request list is empty during import (Chrome DevTools); `supportedFileBytes` is measured and recorded in `docs/BENCHMARKS.md`; a forced out-of-memory loses the capture and WebView2's Refresh returns to an empty, working app with nothing persisted (ADR-0038, which replaced ADR-0001's reload); desktop check: the desktop build imports `minimal` by picker and by drop |
| G2 endpoints (C4) | Every §9.2 engine row passes; every Feature 2 example and the N4 cases (two hex segments, ULID look-alikes) give exactly the expected templates; normalization determinism property passes; every candidate keeps all original paths; grouping goldens over `spec-examples` and `two-origins` reviewed for over- and under-merging. Not built in v0.1.0: the `realistic-shapes` goldens and the 10,000-id polling check; the `view.*` row caps have no test |
| G3 parameters + redaction (C5) | Every §9.4 engine row passes; the splitter cases of ADR-0007 pass; every `secrets-everywhere` canary is absent from all worker messages, diagnostics, errors and snapshots; every policy regex finishes on 100,000-character adversarial strings within 50 ms (committed tests; 1 MB checked once, BENCHMARKS C11.2) |
| G4 schemas (C6) | Every §9.3 row passes; merge-law properties pass; every limit labels and marks Uncertain; `required` never comes from one body; every emitted schema is valid 2020-12 (Ajv strict) and accepts every sample used, arrays cut to `schema.maxArrayElements` by the test itself (out of scope: unexamined elements, bodies past `schema.maxSamples`) |
| G5 exports (C7) | Every §9.5 row passes; both OpenAPI files validate with the validator chosen in C7; JSON and YAML parse to deep-equal objects; goldens match; the injection fixture parses back to the golden structure; zero canaries in any export with default options; no two operations share an OpenAPI path key by accident (A20 collision test); desktop check: `save_export` shows the dialog on every export and writes the chosen file |
| G6 motion (C10) | review-animations verdict Approve; with reduced motion on, e2e shows no transform animation and no opacity animation longer than `--dur-crossfade` (ADR-0033); no animation implies work that is not happening (evidence-integrity rule 9); no long task over 50 ms caused by animation during an import trace |
| G7 release (C11) | `npm run e2e` passes (E2E-01 to E2E-14); `npm run audit` passes; keyboard-only walk of every feature passes; accessibility snapshot has no unnamed control; performance budgets met or the gap recorded with a decision; config tests pass on the release build; the release build imports and exports with networking disabled; installer and window desktop check done; `docs/TEST_REPORT.md` lists every "not verified" item with its reason |

## Performance

Targets are those in `ARCHITECTURE.md` (Performance budgets). Measurement:

- `npm run bench` (C11.2) imports `large-synthetic` at 1, 10, 50 and 150 MB (made beforehand by
  `npm run fixtures:large -- <MB> 1`) in Edge on the production build under the release CSP,
  three runs, median recorded; it also checks the 500 MB refusal and second-import isolation.
- Time to first list: from the file input's change event to the status line reading "Opened",
  with phase times from the phase rows, taken by observers the benchmark installs before load.
- Main-thread long tasks: the benchmark's long-task observer, plus chrome-devtools traces read
  by `node tools/bench/traceTasks.ts`; budget is no task over 50 ms attributable to the app.
- Worker and page memory: `performance.memory` and a heap snapshot in the browser build; the
  desktop renderer's working set from PowerShell; `supportedFileBytes` is set by decision from
  these numbers (100 MB after C11.2).
- Filter latency, detail open and export time: Event Timing and observers around the user
  action, on captures from `tools/bench/benchFixtures.ts` (2,000 and 5,000 endpoints, an
  endpoint with 500 samples, 500 endpoints over 5 origins).
- Every result goes into `docs/BENCHMARKS.md` with machine, build, date and seed.
