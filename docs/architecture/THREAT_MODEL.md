# Threat model

What the app protects, where trust changes, what can go wrong and which test or gate proves
the mitigation. Sections refer to `docs/SPEC.md`, A-numbers to `docs/SPEC_AMENDMENTS.md`,
I-numbers to the invariants in `ARCHITECTURE.md`, gates to `docs/PROGRESS.md` (G1 ingest, G2
endpoints, G3 parameters and redaction, G4 schemas, G5 exports, G7 release).

## Assets

| Asset | Why it matters |
|---|---|
| Secrets and personal data in a capture | Session cookies, bearer tokens, API keys, passwords, emails and names; a HAR is a full copy of a logged-in session (§5) |
| The user's file system | The desktop app can write files; a compromised page must not write anywhere else (Feature 8) |
| Trust in the exported documentation | People build integrations from it; a guess presented as fact costs real time (§1.2) |

## Trust boundaries

```mermaid
flowchart LR
  file[/"HAR file: hostile, secret"/] -- "B1: File → worker (limits, parsing)" --> wk["Engine worker: raw values"]
  wk -- "B2: worker → UI (Safe only, A13 reveal)" --> ui["UI: Safe view-models"]
  ui -- "B3: UI → file system (save dialog, one write)" --> fs[("User-chosen file")]
  ui --x|"B4: app → network (closed)"| net(("Network"))
  wk --x|"B4"| net
```

- **B1** turns hostile bytes into bounded structures: every limit in the policy table applies
  here, before any value is trusted to be small, shallow or well-formed.
- **B2** is the redaction boundary (I2): only `SafeText` and numbers cross, except one
  `RevealedValue` per deliberate reveal.
- **B3** is the only write: a path the user picked in the native dialog, bytes from the export
  encoders.
- **B4** is closed by three layers: no network code, CSP `connect-src` limited to Tauri IPC
  (A12), no network-capable Tauri plugin (I3).

What Tauri gives us (checked in context7, tauri.app security and config reference): plugin
commands are blocked unless a capability grants them; a capability applies only to the listed
windows and to remote URLs only if `remote` is set (we never set it); capability files in
`src-tauri/capabilities` are enabled automatically unless `tauri.conf.json` lists capabilities
explicitly (we list them, so a stray file grants nothing); CSP is enforced only when configured,
and Tauri adds hashes and nonces for bundled scripts; `devCsp` is separate from the release
`csp`; `freezePrototype` and the asset protocol are off by default (we turn
`freezePrototype` on and leave the asset protocol off). C2.2 writes these settings.

## Threats

| Id | Threat | Concrete example | Mitigation in the design | Proof |
|---|---|---|---|---|
| T1 | Script or HTML in a captured body | A `text/html` response holding `<script>` or `<img src=x onerror=...>` | Captured text reaches the DOM only as React text nodes; no `innerHTML`, `dangerouslySetInnerHTML`, `eval` or `new Function` (lint + verify grep); no Markdown or SVG rendering of capture text; CSP blocks inline script (§5.4) | `hostile-markup` fixture: e2e asserts no element, dialog or console error is created; G1, G7 |
| T2 | Prototype-polluting keys | JSON body `{"__proto__":{"admin":true}}`; query parameter named `constructor` | Capture-keyed collections are `Map` or `Object.create(null)`; schema and OpenAPI objects keyed by capture names are built null-prototype and serialized by own keys; `freezePrototype` on in the webview | `hostile-keys` fixture: after the full pipeline `({}).admin === undefined` and the export contains the keys literally; G4, G5 |
| T3 | Deeply nested JSON | A body of 100,000 `[` characters; a HAR nested 10,000 levels | Linear, iterative depth pre-scan before any `JSON.parse` (file: `maxHarDepth`, body: `maxBodyJsonDepth`); every recursive walk capped by policy (untrusted-input rule 4) | `deep-nesting` fixtures at limit, limit + 1 and 100,000: diagnostic, no crash; G1, G4 |
| T4 | Oversized files and bodies | A 600 MB file; a 50 MB response; 200,000 entries | `File.size` checked before reading; body size checked before parsing; analysis only in the worker; above the measured supported size the file is read and the result carries a warning, which the empty screen announces before every import (ADR-0003, ADR-0038); out-of-memory ends the worker and the UI reports it, or, if it takes down the renderer, WebView2 shows its own value-free error page whose Refresh returns to an empty app (ADR-0038); view payloads are paged and capped (`view.*` policy) | Size-limit tests with generated files (never committed); parse-memory spike in C2.4; benchmark runs in C3 and C11.2; G1 |
| T5 | Slow regular expressions | A 1 MB header value of `a` repeated with a final `!` against a value pattern | Only anchored patterns with bounded repetition and no nested quantifiers, all in the policy file (untrusted-input rule 5); no regex built from capture text | Every policy pattern runs against 1 MB adversarial strings within a time budget; G3 |
| T6 | Secret leakage | A bearer token shown in the UI, exported, logged, in an error message, in a snapshot, or copied | UI: Safe types and the projection (I2). Export: same projection; example values (A7) reset after each export; not built in v0.1.0: the §5.3 opt-in originals export. Logs: no `console` in `src/`, value-free diagnostics. Thrown messages: the worker handler replaces any error with a code. Snapshots: built from Safe outputs only. Clipboard: the only copy action copies JSON Schema built from Safe data; a revealed value has no copy action | Canary harness: canary values in fixtures must not appear in any worker message, export, log, error, snapshot file or clipboard write; G3, G5, G7 |
| T7 | Injection into exports | A value `x\n## Endpoints`, a table cell with `\|`, a YAML value `a: b\n- c`, `<img onerror>` in Markdown viewed on a code host | JSON via `JSON.stringify`, YAML via the `yaml` library's serializer with YAML 1.1-compatible quoting (ADR-0020, `serialize.ts`), Markdown via one encoder that escapes structure and HTML characters and picks fences longer than any backtick run; never string concatenation (§5.4, untrusted-input rule 8) | `injection` fixture: each export is parsed back and its structure equals the golden structure; G5 |
| T8 | Unsafe export file names from a host | Host `[::1]:8443`, a 300-character name, `con` (a Windows device name), punycode | Names are a slug: lower-case `[a-z0-9.-]` with other characters replaced, length capped, Windows device names prefixed, fixed suffix; the user still chooses the folder and name in the save dialog | Unit tests with hostile hosts; desktop check of the dialog default name; G5 |
| T9 | Spoofing with control or bidirectional characters | A path containing U+202E so `/user/txt.exe` reads backwards; zero-width spaces making two paths look equal | Control, bidi and zero-width characters are made visible (`\u202E`) in `SafeText` and escaped in exports (untrusted-input rule 6) | `spoofing` fixture: UI text and exports show the escapes; G3, G5 |
| T10 | Data from one capture in the next session | Endpoint list still showing capture A after importing B; a late answer from A's worker | A new import terminates the old worker; every message carries a session id and stale ones are dropped; UI state resets per session; no `localStorage`, IndexedDB or cache API in `src/` (§5.1), except the theme preference: one key, `light` or `dark`, never capture data (ADR-0027) | e2e: import A then B; A's canaries absent from DOM and messages; G3 |
| T11 | Accidental network access | A remote font, a remote source map, an analytics or update library, the dev server's socket in a release | Fonts and assets bundled (§5.1); no remote `sourceMappingURL`; no telemetry or updater dependency; CSP without remote origins (A12); verify greps for `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon` | Chrome DevTools network list empty during import, view and export; release build run with networking disabled (§9.6); G1–G7 |
| T12 | Supply chain | A compromised npm or crate release; an install script; a vendored skill shipping a hook | Lockfiles; exact versions at least two weeks old, maintained, licence recorded (constraint 8); install scripts reviewed when a dependency is added; skills and MCP servers are development tools only, pinned and hashed (`skills-lock.json`, `docs/MCP.md`), hooks reviewed (the taste skill's Stop hook was removed in C0.2) | Dependency review in each ADR that adds one; CI audit (C2.6); G7 security review |
| T13 | Over-claiming | `required: [email]` from one sample; a guessed `securitySchemes`; `/orders/2025` merged into `/orders/{id}` | Claims with provenance and derived levels (I1); weaker reading on doubt; policy-only thresholds; no security scheme (A8), no `default` response, required needs 2 samples (A5); UI copy never upgrades a claim | Golden exports and rule tests for every F2, F6 and F8 "must not"; G2, G4, G5 |
| T14 | A script in the page abusing native commands | Injected script rewriting an exported file, or writing elsewhere | T1 mitigations first; no fs plugin: the only write is the `save_export` command, which opens the native dialog for every call and never returns the path (ADR-0002); no shell, opener, http or updater plugin; window-control permissions only for the custom title bar (ADR-0030): six `core:window` calls (drag, minimize, toggle maximize, close, is-decorated, is-maximized) and `core:event` listen/unlisten, while Rust emits no event (amended C11.3); window-level drop handling so a stray drop cannot navigate the page | Capability file test (exact permission list); desktop check that each export shows the dialog; G7 |
| T15 | A revealed secret left on screen | A user reveals a token and shares their screen later | Reveal is per value, hidden on leaving the endpoint and after `reveal.autoHideSeconds`, never persisted (§5.3, A13) | Unit and e2e tests of the hide triggers; G3 |
| T17 | A development debug channel reaches a loaded capture | During a desktop check the WebView2 DevTools endpoint is open; another local process or a browser tab tries to read the page or run script in it | Development only (ADR-0011): no plugin, socket or global object in any build; the port is opened by `npm run tauri:dev:cdp` / `desktop:cdp` for that one process (never user-wide), on 127.0.0.1, and closed with the app; WebView2 rejects handshakes with a web `Origin` (403); synthetic fixtures only while it is open; out of scope: a malicious local process (as for the HAR file itself) | C2.7 spike: loopback-only listener, 403 for web origins; launcher test (port set on the child only); config tests: no bridge crate or plugin, `withGlobalTauri` false |
| T18 | The WebView2 runtime stores or sends capture data on its own | A renderer out-of-memory: Crashpad writes a minidump holding parts of the capture to `EBWebView\Crashpad\reports` and, by default, reports it to Microsoft; the runtime's own HTTPS connections; its data folder left after uninstall | The shell creates the WebView2 environment itself with custom crash reporting on ("Windows won't send crash data to Microsoft endpoint") and deletes every minidump under WebView2's failure report folder at start and, best effort, at exit, inside the app's data folder only (ADR-0040). The runtime's other connections and its data folder are disclosed in the README | `src-tauri/src/webview_env.rs` Rust tests (options, dump deletion, folder guard); `tests/config/tauri-conf.test.ts` "WebView2 crash reporting"; C11.6 desktop checks before and after the fix (Verification) |
| T16 | A secret inside a URL path, userinfo or URL-valued header | `/password-reset/<token>` seen once; `https://user:pw@host/`; a token in `Referer` or `Location`; `;jsessionid=` | Userinfo always redacted; value patterns on every segment; opaque literal segments withheld as `REDACTED-<n>` numbered per origin; path parameters follow the name terms; applied to every URL-valued field (A20, ADR-0009) | `secrets-everywhere` canaries in each of these places, slug fixture stays literal, path-key collision test; G3, G5 |

## Verification, v0.1.0

C11.3, 2026-12-03, branch `chunk/C11-release` (app code as of `c83c958`; the release exe and
the debug build were built from that tree). Every row names a test (`file :: test name`), a
configuration line or a check run on that date. The Proof column above names fixtures by topic
(`hostile-markup`, `hostile-keys`, `deep-nesting`, `injection`, `spoofing`). In the repo these
cases live in the one `hostile` fixture (`tests/fixtures/hostile.ts`) and in unit tests, as
listed here.

### Checks run on 2026-12-03

| Check | Result |
|---|---|
| Search of `src/` (non-test files) for `fetch(`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`, `importScripts` | No call. The word "WebSocket" appears three times: the A3 traffic-class label (`src/engine/classify/trafficClass.ts:97`) and the unsupported-traffic notice text (`src/ui/states/UnsupportedNotice.tsx`) |
| Search of `src/` for `innerHTML`, `outerHTML`, `dangerouslySetInnerHTML`, `insertAdjacentHTML`, `document.write`, `createContextualFragment`, `DOMParser`, `srcdoc` | No hit |
| Search of `src/` for `eval(`, `new Function`, string `setTimeout` or `setInterval`, non-literal `import()` | No hit |
| Search of `src/` for storage and cookies | `localStorage` only in `src/ui/theme.ts` (ADR-0027, one key). No `sessionStorage`, IndexedDB, cache API or `document.cookie` |
| Search of `src/` for `console.`, `window.open`, `location.*`, `target="_blank"` | No hit. `<a href="#…">` appears only in `src/lab/Lab.tsx`, which is lab code and not in the build |
| Release CSP against its allow-list (`src-tauri/tauri.conf.json`, `security.csp`) | `default`, `script`, `style`, `img`, `font` and `worker-src` are `'self'`; `connect-src` is `ipc: http://ipc.localhost`; `object-src`, `base-uri`, `form-action` and `frame-src` are `'none'`. This matches A12, and the release CSP block of `tests/config/tauri-conf.test.ts` passes. `devCsp` adds only the Vite socket `ws://localhost:1420` and the Fast Refresh preamble hash |
| Capability file against its allow-list (`src-tauri/capabilities/main.json`) | Exactly `allow-save-export`, six `core:window` calls and `core:event:allow-listen` and `allow-unlisten`; window `main` only; no `remote`. `capabilities: ["main"]` is listed explicitly. `build.rs` limits app commands to `save_export`. `tests/config/capabilities.test.ts` passes |
| Security switches (`tauri.conf.json`) | `withGlobalTauri: false`, `freezePrototype: true`, asset protocol off, `dragDropEnabled: false`, no plugin configuration |
| `npm run tauri build -- --debug --no-bundle` | Built `src-tauri/target/debug/api-archaeologist.exe`. The front-end went through typecheck and `vite build` into `dist/` |
| `http://` and `https://` strings in the built front-end (`dist/`, 20 files) | Every hit explained. `www.w3.org` XML, SVG, XLink and MathML namespaces (18 hits in React DOM, never fetched). `https://react.dev/errors/` (2) and `https://base-ui.com/production-error` (1): text inside thrown error messages, never fetched. `https://json-schema.org/draft/2020-12/schema` (1): the `$schema` identifier the Schema tab writes into copied JSON Schema. `https://tailwindcss.com` (1): the licence banner comment in the CSS. `http://` (2) and `https://` (1) in the engine worker: scheme checks in `redact.ts:247` and `fileName.ts:38`. No other URL and no `sourceMappingURL` |
| Lab, demo, fixture and canary strings in `dist/` and the debug exe | No hit in `dist/` for any of the 35 `secrets-everywhere` canary values, any committed fixture file name, `canary`, `src/lab`, `lab.html`, `LabPage`, `tests/fixtures` or `sourceMappingURL`. `HarDemoLive-*.js` is the empty-screen demo (ADR-0036): product code, not lab code. The exe contains `localhost:1420` once, inside Tauri's embedded copy of `tauri.conf.json` (`devUrl`, `devCsp`). A build with bundled assets does not use it: the desktop check below saw only `tauri.localhost`. Its other `http://www.` fragments come from Brotli's static dictionary |
| chrome-devtools MCP on the production build under the release CSP (`vite preview`, port 1421). Steps: import `secrets-everywhere`, export all three formats (3 files), open `POST /login`, its Headers, a reveal of `Location`, Evidence and Schema; then import `hostile` and open every tab of both endpoints | 14 requests, all to `http://localhost:1421`: document, `theme-init.js`, JS, CSS, 7 fonts, favicon, and the worker twice (one per import). No console message, so no CSP report. After `hostile`: no iframe, object, embed, img or link, and `({}).admin` is undefined |
| `npm run e2e` (Edge, production build) | E2E-01 to E2E-14 pass, including E2E-11 (captured HTML and script shown as text, no dialog, no captured element), E2E-12 (no canary in the default export) and E2E-13 (0 requests off 127.0.0.1) |
| webview-cdp and windows-mcp on the release exe with a 128 MB V8 heap (ADR-0038, TEST_REPORT DT-12) | The out-of-memory page shows no capture text. Refresh restores an empty, working app. Requests go only to `tauri.localhost` and `ipc.localhost` |
| Canary harness (`npx vitest run tests/canary`) | 2 files and 12 tests pass, including both positive controls |
| `npm run verify` after the C11.3 fixes | 1,521 tests pass; lint, typecheck, format, rustfmt, clippy and graph checks pass |
| `npm audit` | One critical advisory: GHSA-ghv9-86vm-4v8m on cross-spawn 7.0.6 under eslint. It is dev only and accepted by ADR-0010 and ADR-0044 until 2026-12-31 (upgrade planned 2026-12-13). `npm audit --omit=dev` reports 0. CI now gates on `npm run audit`, whose exception is scoped to `eslint > cross-spawn` and expires 2026-12-31 |
| Licences | Every runtime npm package and the 177 shipped Rust crates are listed in `THIRD_PARTY_NOTICES.md`. All are permissive or MPL-2.0 |
| /security-review (bundled skill) on the diff `main...chunk/C11-release` | No findings. Scope: the C11 changes only (accessible names, bench, launcher, e2e tooling), not the whole app |

### Per threat

| Id | Evidence | Not verified | Verdict |
|---|---|---|---|
| T1 | E2E-11 "Captured HTML and script are shown as text, never run" (`hostile`: the `<script>` text is shown, 0 dialogs, no `img[src="x"]`). e2e fails any scenario on a page or console error (`tools/e2e/e2e.ts`). ESLint bans markup sinks and dynamic code (`eslint.config.js`). `tests/config/tauri-conf.test.ts :: release CSP allows scripts, styles, images, fonts and workers from the app itself only`. `src/engine/export/markdown.test.ts :: … lets no HTML tag from the capture reach the Markdown outside code {}`. The chrome-devtools run above | No check for a created `<script>` element (the CSP blocks inline script anyway). "No Markdown or SVG rendering of capture text" rests on the source search, not a test | Verified |
| T2 | `tests/fixtures/ingest.test.ts :: hostile leaves Object.prototype and its relatives untouched`. `src/engine/export/serialize.test.ts :: … keeps __proto__ as a literal key and the prototype clean`. `src/engine/export/openapi.test.ts :: … keeps a capture path such as /__proto__ as a literal key and the prototype clean`. Per stage: the `classifyBody`, `emit`, `summary`, `readCapture` and `normalizeEntry` tests. `tests/config/tauri-conf.test.ts :: security switches freezes the JS prototype …`. Browser run: `({}).admin` undefined after `hostile` | No single test runs `hostile` through import and export and asserts both a clean prototype and the literal keys in the files | Partly verified |
| T3 | `src/engine/har/readCapture.test.ts :: readCapture refuses nesting deeper than the limit, ignoring brackets inside strings` (includes 100,000 `[`). `src/engine/schema/classifyBody.test.ts :: guards nesting over limits.maxBodyJsonDepth is refused before JSON.parse` (at the limit, limit + 1 and 5,000). `src/engine/redact/redactJson.test.ts :: … withholds a body nested deeper than the policy limit whole (5,000 levels)`. `src/ui/App.test.tsx :: import screen renders the too-deep message with what to do` | The file-level limit + 1 case uses a reduced limit (4), not `maxHarDepth` | Verified |
| T4 | `tests/contract/protocol.test.ts :: import request refuses a file above the size limit without reading it, naming the limit`. `src/engine/schema/classifyBody.test.ts :: guards a body over limits.maxBodyBytes …`. `src/engine/view/strata.test.ts :: evidence strata pages by the policy's entry cap …`. Benchmarks C2.5b, C3.G and C11.2 (`docs/BENCHMARKS.md`). DT-12 out-of-memory recovery (ADR-0038) | Unmeasured: the 8 GB machine, the full pipeline at 400–500 MB (TEST_REPORT "Not verified", 9.6.2) and 200,000 entries. `npm run bench` reports; it does not assert. Known limitation (ADR-0038): imports of 100–500 MB may run out of memory on small machines | Partly verified |
| T5 | `src/engine/redact/valuePatterns.test.ts :: detectSecretValue: hostile 100,000-character strings (T5) …` (9 cases). `src/engine/endpoints/segmentPatterns.test.ts :: classifySegment: hostile input classifies 100,000-character segments …`. At 1 MB: `src/engine/endpoints/url.test.ts :: … finishes in linear time on a 1 MB hostile URL`, `src/engine/redact/names.test.ts :: … splits a 1 MB hostile name in linear time …`, `src/engine/params/inferScalarType.test.ts :: … scans a 1 MB value in one pass …`. C11.2: every policy pattern took ≤ 2.35 ms on 1 MB strings (a throwaway run, `docs/BENCHMARKS.md`) | The committed pattern tests use 100,000 characters, not 1 MB. The "anchored, no nested quantifier" rule is a comment in `policy.ts`, not a check | Partly verified |
| T6 | `tests/canary/views.test.ts :: canary harness on secrets-everywhere no view-model carries a canary, every control is shown, every reveal is right`, with its two positive controls. `tests/canary/exports.test.ts :: … no file or report carries a canary` (with and without observed values), with its positive control. The harness also captures every `console` call. `tests/contract/protocol.test.ts :: … every message is a valid, value-free response`. E2E-12 "Export by default contains no redacted value". The only clipboard write copies JSON Schema built from the Safe `SchemaGroupView` (`src/ui/schema/SchemaTab.tsx`), and a revealed value has no copy action. Dist scan: no canary | Snapshot files: the repo has no snapshot tests, so there is nothing to scan. `CopyButton` takes `() => string`, not `SafeText`, so the clipboard rule holds by review, not by type. Nothing tests directly that the worker handler replaces any error with a code. The opt-in originals export does not exist in v0.1.0 | Partly verified |
| T7 | `src/engine/export/serialize.test.ts :: hostile names and values survive both formats …` (JSON, YAML 1.2, YAML 1.1, a property round trip). `src/engine/export/markdown.test.ts :: buildMarkdown: hostile strings keep the structure (T7, T9) keeps every heading, table row and fence intact` (both settings). `src/engine/export/encode.test.ts :: mdCell … (property)`, `:: mdFence … (property)` and `:: mdText …`. `tests/contract/openapiValid.test.ts :: fixture hostile validates as OpenAPI 3.1 in JSON and YAML` | No `injection` fixture and no golden export of a hostile capture. Parse-back is proven at encoder and serializer level | Partly verified |
| T8 | `src/engine/export/fileName.test.ts :: exportFileName (THREAT_MODEL T8) …`: 17 tests covering device names, IPv6, punycode, separators, control and bidi characters, the length cap, and a property test. Rust `refuses_names_the_engine_never_makes` and `filters_follow_the_export_suffix` (`src-tauri/src/lib.rs`). Desktop check of the dialog's default name: TEST_REPORT DT-04 and DT-05 (C7.4b) | The dialog's default name was checked on the dev build, not the release exe | Verified |
| T9 | `src/engine/view/safe.test.ts :: escaping (T9) makes control, bidirectional and zero-width characters visible`. `src/engine/endpoints/report.test.ts :: report: value-free display makes control, bidirectional and zero-width characters visible`. `src/ui/body/jsonLines.test.ts :: textLines and bodyLines shows control and bidi characters as visible marks, never raw`. `src/ui/importText.test.ts :: displayName …`. The Markdown T7/T9 tests. `fileName.test.ts :: … from control and bidi characters as escaped by visible()` | No end-to-end check that U+202E in `hostile` shows escaped in the UI and in the exports | Partly verified |
| T10 | `src/worker/sessions.test.ts :: two sessions in a row carry no canary of the first capture into any reply of the second (THREAT_MODEL T10)` (added in C11.3; its positive control was run). `:: … share nothing …` and `:: … drops the first session's late replies …`. `src/worker/client.test.ts :: engine client terminates the previous worker before creating the next one`. `src/state/store.test.ts :: … drops answers from an older session …`. `src/ui/reveal/revealer.test.ts :: … drops a reply for another field or an older session …`. `tests/config/storage.test.ts`. C11.2 bench "second import shares nothing" (DOM) | The DOM half rests on `App.test` (fake engine) and the bench run, which prints rather than asserts. No e2e imports A then B | Verified for messages; DOM partly verified |
| T11 | E2E-13 "No request leaves the local server in any scenario". The chrome-devtools run above (own origin only). Desktop request list (DT-12: `tauri.localhost`, `ipc.localhost`). `tests/config/tauri-conf.test.ts :: release CSP connects only to Tauri IPC` and `:: … no remote, wildcard, data, blob or unsafe source in any directive`. `tests/config/fonts.test.ts :: bundled fonts no stylesheet loads anything from another origin`. `tests/config/dependencies.test.ts :: package.json runtime dependencies equal the allow-list …`. Dist scan: no remote `sourceMappingURL` | C11.G: the release app ran with WebView2 network emulation Offline: import, reveal and export worked, requests only to tauri.localhost and ipc.localhost (TEST_REPORT DT-20). The network adapter itself was not switched off (Remains unverified) | Verified (offline emulated) |
| T12 | `tests/config/dependencies.test.ts :: package.json runtime dependencies equal the allow-list, pinned exactly, with the recorded licences`, `:: Cargo.toml pins every crate exactly …` and `:: Cargo.toml has only the allow-listed dependency sections and crates`. Dependency reviews in ADR-0010, ADR-0020, ADR-0028 and ADR-0031. The CI audit gate `npm run audit` (`tools/audit/audit.ts`, `tests/tools/audit.test.ts`, added in C11.3). `tests/config/mcp.test.ts`. The `npm audit` run above | No Rust advisory audit (cargo-audit is not installed and was not added). No lockfile age check (open in PROGRESS C2.6). No test checks the `skills-lock.json` hashes. The new audit step's CI run is checked when this branch is pushed | Partly verified |
| T13 | `src/engine/export/openapi.test.ts :: buildOpenApi: SPEC F8 generation rules does not invent authentication …`, `:: … does not invent response codes and never adds default`, `:: … does not invent endpoints …` and `:: … never upgrades a claim in its prose …`. `src/engine/schema/emit.test.ts :: SPEC F6 examples (A5 form) one object: same schema, but required is withheld after one body`. `src/engine/endpoints/normalizePaths.test.ts :: … keeps /api/v2/users and /products/2025/special literal`. Golden exports for 4 fixtures. `tests/contract/traceability.test.ts` | No list maps every F2, F6 and F8 "must not" to a test | Verified |
| T14 | `tests/config/capabilities.test.ts`: the exact permission list, no default set, only the title bar's window calls, no event emitted from Rust, commands limited to `save_export`. `tests/config/dependencies.test.ts :: Tauri plugins are only the dialog plugin …` and `:: … not installed on the JavaScript side`. `tests/config/tauri-conf.test.ts :: security switches configures no plugin`. `src/platform/index.test.ts :: … calls save_export once per file …`. A dialog for each export: DT-04 and DT-05. The dialog plugin links `tauri-plugin-fs` as a library but never registers it; its `try_fs_scope()` does nothing without the plugin, and no capability grants it. Row text amended in C11.3 for ADR-0030 | No test of "a stray drop cannot navigate the page" at window level. The dialog for each export was checked on the dev build | Verified |
| T15 | `src/ui/reveal/RevealValue.test.tsx :: reveal of one withheld value (C9.7b, SPEC §5.3) hides again after the policy's seconds …`, `:: … hides when the endpoint or the session changes, and on Hide` and `:: … hides on window blur, even when kept shown`. `src/state/store.test.ts :: session store (ADR-0008) never stores a revealed value …`. E2E-08. DT-06 and DT-07 | Hiding on blur in the desktop window (TEST_REPORT "Not verified"). Auto-hide and blur have no e2e | Verified |
| T16 | `secrets-everywhere` canaries in userinfo, an opaque segment, `;jsessionid`, `Referer` and `Location`, checked by the canary harness (views and exports). `src/engine/redact/redact.test.ts :: redactUrl hides userinfo, query values, fragment tokens and ;name=value path parameters`, `:: redactUrl numbers opaque and token-shaped path segments …`, `:: redactHeaders redacts URL-valued headers as URLs` and `:: redactUrl keeps slugs, ids, UUIDs and relative URLs readable`. `src/engine/view/safe.test.ts :: constructors redact before escaping numbers withheld path segments per origin` | No path-key collision test (PROGRESS C7: no capture that makes two templates collide was found) | Partly verified |
| T17 | ADR-0011, C2.7 spike: the listener is on loopback only and answers a web `Origin` with 403. `tests/tools/launch.test.ts :: devtoolsEnv adds the debugging port to a copy of the environment …` and `:: the debugging port is opened only by the launcher …`. `tests/config/tauri-conf.test.ts :: security switches does not inject a global Tauri object`. No bridge crate or plugin (dependency allow-list tests). The C11.3 desktop runs used synthetic fixtures only | The spike is recorded in prose; nothing re-runs the 403 check | Verified |
| T18 | Before the fix (C11.6, installed release, TEST_REPORT DT-13 to DT-16): over 3 minutes of 2-second samples (`Get-NetTCPConnection` for the app and every descendant process) the page's renderer owned no socket; the WebView2 browser process held HTTPS to Microsoft (40.99.10.98) from 2 s after launch, before any import, and the network service HTTPS to Microsoft (150.171.27.11); after a forced out-of-memory the crash handler held HTTPS to Microsoft (135.233.45.221), and the C11.2 dump contained the capture's host name; `--disable-breakpad` did not stop the dump. After the fix (ADR-0040, release exe, WebView2 158.0.4370.45, TEST_REPORT DT-17 to DT-19): four old dumps deleted at start with Crashpad's `settings.dat` and `metadata` kept; a forced out-of-memory wrote a dump locally and the crash handler opened no connection in the 108 s sampled after the crash (1-second samples); the dump was gone after a normal close; import, export through `save_export` and the stored theme work. All 35 canaries absent from the data folder after a canary session (C11.6) | What WebView2 itself sends over its other connections (TLS, not inspected) | Verified (crash reporting); runtime connections disclosed |

### Unverified, stated plainly

- The release app was not run with networking switched off (T11).
- No Rust dependency advisory audit was run (T12).
- The 8 GB machine and the full pipeline at 400–500 MB are unmeasured; on a small machine such
  an import may run out of memory (T4, ADR-0038).
- The suite tests policy patterns at 100,000 characters; the 1 MB run was not committed (T5).
- No end-to-end test of `hostile` checks the prototype and the literal keys in the exports (T2)
  or the bidi escapes in the UI and exports (T9); there is no golden export of a hostile
  capture (T7).
- There is no path-key collision test (T16), and there are no snapshot tests to scan (T6).
- WebView2's own connections (not crash reporting) are not under the app's control; their
  content was not inspected (T18).
- The new CI audit step has not run in CI yet; it runs on this push.

## Out of scope

- **A malicious local user.** Anyone who can run code as the user can read the HAR file
  directly; the app adds no protection against that.
- **Memory forensics.** Raw values live in worker memory during a session; a terminated worker's
  memory is released, not wiped.
- **Bugs in the webview.** WebView2 and its updates are Microsoft's; we rely on its sandbox and
  CSP enforcement.
- **The HAR file on disk and the exported files after saving.** They belong to the user.

## Security model (README summary)

> **How API Archaeologist handles your capture**
>
> - **The app sends nothing anywhere.** The app makes no network requests: no telemetry, no
>   updates, no accounts, no AI. Its content security policy blocks outbound connections, and
>   fonts are bundled. Microsoft's WebView2 runtime, which draws the window, keeps its own
>   connections to Microsoft; its crash reports stay on the machine and are deleted (T18).
> - **Your capture stays in memory.** It is read only while open, never cached or saved by the
>   app, and discarded when you import another file or close the app.
> - **Secrets are hidden by default.** `Authorization`, `Cookie` and similar headers, and fields
>   such as `password` or `token`, show as `[REDACTED]` everywhere, including exports. You can
>   reveal one value at a time; it hides itself again.
> - **Exports hold structure, not your data.** By default they contain endpoints, parameter
>   names, types and schemas. Example values are opt-in, and original secrets need a second,
>   separate opt-in that resets after each export.
> - **Captured content is treated as text.** HTML or script in a response is shown as plain
>   text and never run; URLs are not clickable; requests are never replayed.
> - **Facts and guesses are labelled.** Everything is marked Observed or Inferred with the
>   number of samples behind it. One capture shows what one session did, not what the API
>   guarantees.
> - **The app writes only where you choose**, through the system save dialog.
> - **Not covered:** anyone with access to your account can read the HAR file itself; treat it
>   like a password.
