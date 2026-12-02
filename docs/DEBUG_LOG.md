# Debug log

One entry per failure that needed the debug-protocol skill, newest first. Never paste capture
values here: use names, counts and find numbers.

Template:

```markdown
## YYYY-MM-DD · C<n>.<m> · <symptom in one line>
- Reproduce: <command + error>
- Layer: <fixture | engine | worker | state | UI | shell>
- Root cause: <what was actually wrong>
- Fix: <what changed, commit hash>
- Recognize it next time: <the tell-tale sign>
```

## Entries

## 2026-12-01 · C4.5 · Lint rejects the traffic rule lookup in the CLI report as unsafe `any`
- Reproduce: `npm run verify` → `lint` → `no-unsafe-member-access` at
  `src/engine/endpoints/report.ts:159`, `TRAFFIC_RULES[rule].explanation`.
- Layer: engine
- Hypotheses: (1) `rule` is the wide `RuleId` (N1–N4, F-rules), not a key of `TRAFFIC_RULES`
  → confirmed by the provenance type in `model/claim.ts`.
- Root cause: indexing a record with a key type wider than its keys.
- Fix: an `isTrafficRule` guard (`Object.hasOwn`); the rule id itself is printed otherwise.
  Commit: C4.5 commit.
- Recognize it next time: unsafe-`any` on a record lookup keyed by a provenance rule.
- Then: the new report test expected `"ab1"` ×11 to stay visible; it is all hex, so the N4
  hex shape correctly withholds it. Wrong test, not engine: the example became `"xy1"` ×11.

## 2026-12-01 · C4.2 · Lint rejects the policy rule-order test as unsafe `any`
- Reproduce: `npm run verify` → `lint` → `no-unsafe-call` / `no-unsafe-assignment` at
  `src/engine/policy.test.ts:36`, the `order.findLastIndex(...)` call.
- Layer: engine (test only)
- Hypotheses: (1) `findLastIndex` is ES2023 and missing from the `ES2022` lib → confirmed,
  `tsconfig.json` and `tsconfig.node.json` list `"lib": ["ES2022", ...]`.
- Root cause: an ES2023 array method used against an ES2022 type library, so it had no type.
- Fix: compute the last API index with `map` and `Math.max`. Commit: C4.2 commit.
- Recognize it next time: unsafe-`any` lint errors on a built-in method call; check its ES year.

## 2026-12-01 · C3.5 · Typecheck fails on plain numbers as find numbers in UI tests
- Reproduce: `npx tsc -p tsconfig.json`: `src/ui/App.test.tsx: Type 'number' is not assignable
  to type 'EntryId'` (12 places) after the screen tests built diagnostic groups by hand.
- Layer: UI (test source)
- Root cause: `DiagnosticGroup.entryIds` holds branded `EntryId`s; the UI may not import engine
  values (layer rule) and id casts are banned outside `ids.ts`, so a UI test cannot make one.
- Fix: `tests/support/viewModels.ts` builds groups with the engine's real constructor; the UI
  test imports that helper. No rule relaxed. Commit: C3.5 commit.
- Recognize it next time: a UI test that needs a branded engine value; add a test-support
  builder instead of a cast.

## 2026-12-01 · C3.4 · Two small test failures while changing the protocol (recorded late)
- Reproduce: (1) `src/worker/client.test.ts` "sends one import per worker" timed out after the
  validators started rejecting unknown keys; (2) `npx tsc -p tsconfig.node.json`:
  `src/worker/client.ts: 'Worker' only refers to a type` once `tests/contract/sessions.test.ts`
  imported the client.
- Layer: worker (test source)
- Root cause: (1) the fake reply spread the request, so it carried a `file` key and the strict
  validator dropped it, as designed; (2) `tests/` is typechecked with Node types, which have no
  `Worker` value.
- Fix: (1) the fake reply sends only the envelope keys; (2) the isolation test moved to
  `src/worker/sessions.test.ts`, typechecked with DOM types. Commit: C3.4 commit `084e6e4`;
  these two entries were promised in that commit message and are added here in C3.5.
- Recognize it next time: a test reply built by spreading a request; a test under `tests/` that
  imports browser-only code.

## 2026-12-01 · C3.4 · Browser and CLI disagree on the skipped count of one fixture
- Reproduce: browser build (`npm run dev`, Playwright MCP, Chromium 158) importing
  `tests/fixtures/malformed-entries.har` showed "12 entries, 9 skipped"; `npm run analyze` and
  the unit tests (Node 24.14) report 10 skipped for the same file.
- Layer: engine (URL parsing differs by runtime)
- Hypotheses: (1) Chromium's `URL` accepts a host that Node rejects, so find number 11
  (`https://exa mple.test/`) is kept in the browser: confirmed, `new URL` gives
  `https://exa%20mple.test/` in Chromium and throws in Node; the URL Standard says failure
  (forbidden host code point). Not needed: (2) a stale worker bundle, (3) a different fixture.
- Root cause: the engine trusted the runtime's URL parser, and Chromium's is more lenient than
  the Standard for hosts, so the same capture gave different evidence in the app and the CLI.
- Fix: `src/engine/har/url.ts` parses with `URL`, then refuses a host that still holds a
  forbidden host code point (C0 controls, space, `# % / : < > ? @ [ \ ] ^ |`, DEL), which is
  the Standard's answer in both runtimes; unit tests in `url.test.ts`. The browser then showed
  "12 entries, 10 skipped". Commit: C3.4 commit.
- Recognize it next time: any engine result that differs between `npm run analyze` and the
  app; compare the built-in the engine relies on in both runtimes first.

## 2026-12-01 · C3.3b · Lint fails on the property test's mutation type
- Reproduce: `npm run verify` stopped at `lint`: `no-redundant-type-constituents` ('unknown'
  overrides all other types in `Json | typeof DELETE`) and `prefer-const` in
  `tests/property/normalizeEntry.test.ts`.
- Layer: fixture (test source)
- Hypotheses: (1) switch `Json` to fast-check's `JsonValue`: refuted, `tsc` then rejected the
  path walk over `JsonValue | undefined`; (2) a tagged union for the mutation: confirmed.
- Root cause: a union of `unknown` with a symbol sentinel collapses to `unknown`.
- Fix: `{ delete: true } | { delete: false; value }`, and `const root`. No rule relaxed.
  Commit: C3.3b commit.
- Recognize it next time: a sentinel beside `unknown`; tag the union instead.

## 2026-12-01 · C3.3a · Lint fails on untyped values in new tests
- Reproduce: `npx eslint src/engine` and later `npm run verify` stopped at `lint`:
  `@typescript-eslint/no-unsafe-assignment` in `normalizeEntry.test.ts` (a `JSON.parse` result)
  and `normalizeEntry.fixtures.test.ts` (an `Object.fromEntries` over optional find numbers).
- Layer: fixture (test source)
- Root cause: both values were typed `any` and assigned to an untyped `const`.
- Fix: annotate the parse result as `unknown`; give the entries an explicit `[string, string]`
  tuple type. No rule relaxed. Commit: C3.3a commit.
- Recognize it next time: `JSON.parse` or `Object.fromEntries` in a test; type the result first.

## 2026-12-01 · C3.2 · Lint fails on a literal byte-order mark in a test
- Reproduce: `npm run verify` stopped at `lint`: `readCapture.test.ts 38:21 Irregular
  whitespace not allowed (no-irregular-whitespace)`.
- Layer: fixture (test source)
- Root cause: the BOM test was written with a `﻿` escape inside a template literal, but
  the file on disk held the literal U+FEFF character (bytes EF BB BF), which ESLint rejects.
- Fix: build it as `String.fromCharCode(0xfeff)`, so the source stays ASCII; a scan of
  `src/engine` found no other non-ASCII characters outside comments. Commit: C3.2 commit.
- Recognize it next time: any test needing an invisible or control character; build it from its
  code point.

## 2026-12-01 · C2 close · CLI and app disagree on a HAR with a byte-order mark
- Reproduce: a `{"log":{"entries":[1]}}` file prefixed with EF BB BF; `npm run analyze -- bom.har`
  printed `{"error": "not-json", "ok": false}`, exit 1; `new Blob([bytes]).text()` (the worker's
  path) strips the BOM, `readFileSync(file, "utf8")` keeps U+FEFF (both checked in Node 24).
  Found by the C2 close code review, together with a raw stack trace for a directory path.
- Layer: tools (CLI input decoding), not the engine
- Root cause: the CLI decoded the file differently from the app; JSON.parse rejects U+FEFF.
- Fix: read bytes and decode with `TextDecoder("utf-8")` (strips the BOM, like Blob.text);
  reject non-files and read errors with exit 2. Tests: BOM file → 1 entry; directory → exit 2
  without a stack trace. Commit: C2 close fix (CLI).
- Recognize it next time: CLI and app disagree on the same file; check how each decodes text.

## 2026-12-01 · C2 close · A Worker that cannot be created leaves the UI on "Reading…"
- Reproduce: `createEngineClient(() => { throw … }).importFile(file)` threw synchronously;
  App's `void open(file)` became an unhandled rejection and the status never left "Reading the
  file…". Found by the C2 close code review.
- Layer: worker client
- Root cause: `factory()` ran outside the returned promise.
- Fix: catch the factory error and resolve `{ kind: "failed", reason: "worker-error" }`.
  Test: throwing factory → failed outcome. Commit: C2 close fix (client).
- Recognize it next time: any synchronous step before a returned promise in the client.

## 2026-12-01 · C2.3 · Rust smoke test does not compile: runtime type not inferred
- Reproduce: `npm run verify` → `test:rust` → error[E0283] "type annotations needed for `W`"
  at `let context = tauri::generate_context!();` in the new `#[cfg(test)]` module of lib.rs.
- Layer: shell
- Root cause: `generate_context!` yields `tauri::Context<R: Runtime>`; outside
  `Builder::run` nothing fixes `R`.
- Fix: annotate `tauri::Context<tauri::Wry>` (the default runtime). Commit: C2.3 commit.
- Recognize it next time: E0283 on a Tauri macro used outside the builder chain.

## 2026-12-01 · C2.1 · Cargo resolved crates younger than two weeks
- Reproduce: after `npm create tauri-app` and the first `npm run tauri dev`, a crates.io
  publish-date audit of every registry crate in `src-tauri/Cargo.lock` (cutoff 2026-11-17)
  listed 40 of 434 crates as too new, including tauri 2.13.0, wry 0.58.2 and tao 0.38.0
  (constraint 8). npm was not affected: `npm install --before=2026-11-17` resolves the whole
  tree by date.
- Layer: shell (dependency resolution)
- Root cause: the template's `version = "2"` ranges let Cargo pick the newest compatible crates,
  and Cargo has no date-based resolution.
- Fix: exact pins `tauri = "=2.12.6"` and `tauri-build = "=2.7.5"`, then
  `cargo update -p <crate>@<version> --precise <newest older compatible>` per flagged crate,
  dependents before dependencies; re-audit shows none too new. Commit: C2.1 scaffold commit.
- Recognize it next time: any `cargo update` or new crate; rerun the age audit before
  committing a changed `Cargo.lock` (C2.3 turns it into a check).

## 2026-12-02 · C5.1 · New limit code missing from the UI's diagnostic text table
- Reproduce: `npm run verify` after adding `limit-type-samples` to `DIAGNOSTIC_CODES`; expected
  green, actual `typecheck:app` TS2741 in `src/ui/importText.ts`: property missing in the
  `Record<DiagnosticCode, string>` table.
- Layer: UI (copy table typed over every diagnostic code).
- Hypotheses: (1) the table is exhaustive by type, so every new code needs its text: confirmed
  by the error naming only that key. No other hypothesis needed.
- Root cause: new code added in the engine without its UI text.
- Fix: text "Narrower type withheld: too few requests"; verify green. Commit: C5.1 commit (the
  fix belongs to the change that added the code; a separate commit would leave one red).
- Recognize it next time: any new `DiagnosticCode` needs its `importText.ts` entry; the type
  check is the guard working as intended.

## 2026-12-02 · C5.3 · Parameter names in alternating case were not redacted
- Reproduce: `npx vitest run src/engine/redact`; expected every SPEC §5.2 name to match in every
  case variant; actual 8 failures: `tOkEn`-style names returned no rule, and `access_token`
  returned term `accesstoken` where the test expected `token`.
- Layer: engine (`src/engine/redact/names.ts`).
- Hypotheses: (1) the splitter reads alternating case as camel case and splits the name into
  short words: confirmed, `pAsSwOrD` → `p, as, sw, or, d`. (2) first-match order returns the
  two-word join before the single word: confirmed by the received term; the rule is right, the
  expectation was wrong.
- Root cause: the word match alone is not a superset of §5.2's whole-name match, which ADR-0007
  says it is.
- Fix: test the whole name with separators removed against the terms first, then words;
  expectations for `access_token` and `refresh_token` corrected. Commit: C5.3 commit.
- Recognize it next time: any splitter change must rerun the §5.2 case-variant table.

## 2026-12-02 · C5.4b · A `;jsessionid=` path parameter was not redacted
- Reproduce: `npx vitest run src/engine/redact`; expected `/a;jsessionid=[REDACTED]`, actual the
  canary in clear.
- Layer: engine (`redact.ts` path parameters → `names.ts` name terms).
- Hypotheses: (1) the `;` parameter is not parsed: refuted, the query and fragment in the same
  URL were redacted and the segment kept its `;` structure. (2) `jsessionid` matches no term:
  confirmed, it is one word, and ADR-0007 covered session cookies only as cookies.
- Root cause: session cookie names carried in URLs (THREAT_MODEL T16) were missing from the terms.
- Fix: `jsessionid` and `phpsessid` added to `redact.nameTerms` (ADR-0016). Commit: C5.4b.
- Recognize it next time: a secret named by one fused word needs that word as a term; the canary
  harness (C5.6) lists every such place.

## 2026-12-02 · C5 close · A token containing "http" was cut in two in text redaction
- Reproduce: self-review of `redactText`; test `redactText("id xY7http<30 base64url chars> end")`
  expected `id [REDACTED] end`, actual the token in clear.
- Layer: engine (`src/engine/redact/redact.ts`, `redactText`).
- Hypotheses: (1) the loop cuts the text at every "http", URL or not, so a token is tested as two
  halves that are each too short for a detector: confirmed by the failing test. No other needed.
- Root cause: a bare "http" advanced the cut position instead of only the search position.
- Fix: skip non-URL "http" by moving the search index only; the URL branch also moves the search
  index past the URL. Commit: the C5 close fix commit.
- Recognize it next time: a scanner that looks ahead for a marker must not split tokens at a
  marker it then rejects.
## 2026-12-02 · C6.3b · Ajv rejected or skipped valid emitted schemas
- Reproduce: `npx vitest run tests/property/emitSoundness.test.ts`; (a) counterexample
  `[{"\ud800":null}, null]`: `URIError: URI malformed` from `ajv.compile`; (b) a body with a
  wrong type under a `__proto__` property validated as true, expected false.
- Layer: test tooling (Ajv 8.20.0), not the engine: the emitted schemas contain both names as
  ordinary `properties` keys (`emit.test.ts`, JSON text checked).
- Hypotheses: (1) the engine drops the `__proto__` subschema: refuted, the schema object holds
  the key and its subschema. (2) Ajv drops it: confirmed, `allSchemaProperties` in
  `ajv/dist/vocabularies/code.js` filters `"__proto__"`, with a plain or a null-prototype schema
  alike. (3) Ajv's JSON-pointer escaping fails on lone surrogates: confirmed,
  `escapeFragment` calls `encodeURIComponent` (`ajv/dist/compile/util.js`).
- Root cause: two validator limits, not schema faults.
- Fix: the test helper renames every property name to `p` plus the hex of its code units, in the
  schema and the data alike, so both names are still validated; both limits pinned by a test.
  Commit: C6.3b.
- Recognize it next time: C7's OpenAPI validator meets the same names; a "valid" result for a
  `__proto__` property proves nothing with Ajv.
## 2026-12-02 · C7.3a · Pipe-count property failed on a row with an astral character
- Reproduce: `npm run verify` (test step), then `npx vitest run src/engine/export/encode.test.ts`
  (fails about one run in five); counterexample cells `["\u{10000}", "\\", ""]`; expected 4
  splitting pipes in the row, the helper counted 3.
- Layer: test helper, not the encoder: the row text was correct (every content pipe escaped, cells
  space-padded).
- Hypotheses: (1) the helper mixes code-point positions (`[...row]`) with code-unit indexing
  (`row[i - 1]`): confirmed by a probe test, the old helper gave 3 and a code-unit walk 4.
  Not needed: (2) the encoder leaves a pipe unescaped, (3) a backslash at a cell end escapes
  the separator.
- Root cause: after a surrogate pair, the look-back read the character one position too early.
- Fix: `splitting` walks UTF-16 code units; a regression test pins the counterexample. Commit:
  C7.3a.
- Recognize it next time: never index a string with positions from `[...str]` or `for...of`.
## 2026-12-02 · C7.5 · oneOf branches carried no find numbers
- Reproduce: `npx vitest run tests/contract/traceability.test.ts` on the new mixed-types fixture;
  7 problems such as `responses[200][application/json].schema.properties["v"].oneOf[0]:
  observations without find numbers`. Expected every schema node to name the bodies it rests on.
- Layer: engine (`src/engine/schema/emit.ts`, `summary.ts`), not the export: the OpenAPI builder
  copies each node's provenance as it is. A first run had also flagged observedHeaders; that was
  the test reading nested evidence where it is inline, fixed in the test.
- Hypotheses: (1) `branch()` gives scalar and array kinds an empty id list because the summary
  keeps bodies only per node and per object: confirmed by reading `branch()` (`ids` stays `[]`
  except for objects) and by two new emit tests failing. Not needed: (2) the export drops ids,
  (3) the find-number cap empties short lists.
- Root cause: TypeSummary counted values per scalar kind but did not record which bodies had them.
- Fix: TypeSummary.scalarBodies and ArraySummary.bodies (sorted unions in merge, so the merge laws
  hold); a branch uses its kind's bodies, `number` the union of integer and number. Commit: the
  fix(schema) commit before C7.5.
- Recognize it next time: an inference that names a count must name the samples behind that count,
  not the samples of its parent.
## 2026-12-02 · C7.G · An empty schema exported for a body that never parsed
- Reproduce: `npm run analyze -- tests/fixtures/hostile.har --out <folder>`; the 5,000-deep JSON
  request body appeared as `"schema": {}` with x-archaeologist "0 of 0 samples", and the Markdown
  said "Inferred schema (0 of 0 samples, Uncertain)". Expected: no schema, and the reason.
- Layer: engine (`src/engine/schema/endpointSchemas.ts` buildGroup); the exporters printed the
  group as it came.
- Hypotheses: (1) a JSON group whose chosen bodies all fail to parse is still marked inferred and
  emits the summary of zero samples: confirmed (`parsed: 0`, `state: "inferred"`, schema `{}`;
  a failing endpointSchemas test). Not needed: (2) the export drops a note, (3) classifyBody calls
  a too-deep body json (it does, by its text; parsing is where depth is checked).
- Root cause: buildGroup emitted a schema whatever the number of parsed bodies.
- Fix: with no parsed body the group is unavailable with the note "no body could be parsed" and
  keeps its sampled counts; OpenAPI lists the media type without a schema and with the note; the
  Markdown says no body could be parsed; the worker validator accepts the new note. Partial
  parses still infer from the parsed bodies. Commit: the fix(schema) commit in C7.G.
- Recognize it next time: a claim with zero samples is not Uncertain, it is absent.
## 2026-12-02 · C7 close · File-name trim was quadratic on long dash runs
- Reproduce: the C7 self-review timed `"a" + "-".repeat(n) + "b"` through the trim regex
  `/^[-.]+|[-.]+$/g`: 10,000 → 57 ms, 40,000 → 908 ms, 160,000 → 14.3 s. A new test with a
  1.2-million-character hostile host hung `npx vitest run src/engine/export/fileName.test.ts`
  until the 120 s timeout killed it.
- Layer: engine (`src/engine/export/fileName.ts`), reached from any export of such a host.
- Hypotheses: (1) the unanchored `[-.]+$` alternative restarts at every position of a long run
  and rescans it to the end: confirmed by the timings growing four times faster than n. Not
  needed: (2) the run-collapsing replace (one pass per run), (3) the device-name test (anchored).
- Root cause: a backtracking regex on unbounded capture-derived text (untrusted-input rule 5).
- Fix: trim by walking in from both ends; the test now runs in milliseconds. A search of src/ for
  other unanchored run-at-end regexes found none. Commit: the fix(export) commit at the C7 close.
- Recognize it next time: `X+$` without `^` on input whose length the capture controls.
## 2026-12-02 · C8 close · Storage lint-exception test red on CI only, since C8.2b
- Reproduce: CI (windows-latest, Node 22) `npm run verify` on every C8 push from c2344a6:
  `tests/config/storage.test.ts`: "src/ui/theme.ts still rejects network, eval and
  sessionStorage" (expected 0 to be ≥ 3) and "any other src file still rejects localStorage"
  (expected [] to include no-restricted-globals). Locally (Node 24) and in a clean clone after
  `npm ci`: green. Not noticed until the PR, because CI was not checked between pushes.
- Layer: test tooling (ESLint's Node API inside Vitest); the app and `eslint .` are unaffected.
- Hypotheses: (1) the TS files are ignored on CI: refuted (instrumented b3f280e: `isPathIgnored`
  false, all three no-restricted rules resolved). (2) `warnIgnored: false` drops the results:
  refuted (44c6f83: a second identical plain call returned every expected rule). (3) The first
  typed `lintText` of a .ts file on a fresh ESLint instance returns no messages on CI: confirmed
  by the same run; the same messages also showed `no-unsafe-call` "type could not be resolved".
- Root cause: still unknown below that line (a cold typed-lint program on Node 22 is the lead;
  Node 22 is not installed here to step through it). The test depended on it; the lint step
  itself lints files from disk with `lintFiles` and stays green.
- Fix: the TS cases assert ESLint's resolved rule options (`calculateConfigForFile`): theme.ts
  bans fetch, eval, sessionStorage and caches but not localStorage; App.tsx bans localStorage.
  public/theme-init.js keeps the behavioural lint, which passes on CI. Instrumentation removed.
  Commit: the fix(config) commit at the C8 close.
- Recognize it next time: an ESLint `lintText` check on a typed .ts file that passes locally
  and returns nothing on CI; check rule configuration instead, and look at CI after each push.

## 2026-12-02 · C9.1 · Storage scan matched the word "caches" in a test name
- Reproduce: `npm run verify`, test step: `tests/config/storage.test.ts` "no file outside the
  theme files mentions a storage API" failed on `src/state/store.test.ts`. Expected no match;
  the regex `\b(localStorage|sessionStorage|indexedDB|caches)\b` matched.
- Layer: test text, before any app code (the store uses no storage API).
- Hypotheses: (1) the new test name "caches a detail…" contains the word `caches`: confirmed by
  grep (only hit, line 215). No second hypothesis needed.
- Root cause: ADR-0027's scan is a whole-word text match on purpose; English prose triggers it.
- Fix: renamed the test ("keeps one detail per session and endpoint…"); the scan is unchanged.
  Commit: the C9.1 commit.
- Recognize it next time: avoid the words localStorage, sessionStorage, indexedDB and caches in
  any src/ file, comments and test names included.

## 2026-12-02 · C9.2 · Two lint errors before the commit
- Reproduce: `npm run verify`, lint step: `no-control-regex` on the file-name escape in
  `src/ui/importText.ts` (a character class from U+0000) and `unbound-method` on
  `expect(client.dispose)` in `src/ui/App.test.tsx`.
- Layer: UI source and its test; no app behaviour involved.
- Hypotheses: (1) both rules fire as designed on new code: confirmed by reading each message.
- Root cause: a regex is the wrong tool for a code-point check the rule forbids; the test read a
  method off an object.
- Fix: `displayName` checks code points in one pass (no regex, new hostile-name test); the test
  keeps its own `vi.fn()` reference. No rule disabled. Commit: the C9.2 commit.
- Recognize it next time: match control and bidi characters by code point, not by regex.

## 2026-12-02 · C9.6a · Storage scan matched "caches" again, and an unneeded cast
- Reproduce: `npm run verify`: lint (`no-unnecessary-type-assertion` on `update({ [field]: next }
  as Partial<StoreState>)` in src/state/store.ts) and then tests/config/storage.test.ts on the
  test name "schemas and evidence caches (C9.6)" in src/state/store.test.ts.
- Hypotheses: (1) the same whole-word scan as C9.1: confirmed by grep; (2) the cast was left from
  a draft: confirmed by the rule message.
- Root cause: the C9.1 lesson was in the log but not in the habit; the scan is right.
- Fix: renamed the test; removed the cast. Commit: the C9.6a commit.
- Recognize it next time: grep the diff for `\bcaches\b` before running verify.

## 2026-12-02 · C9.9b · The new e2e suite failed 12 of 13 scenarios
- Reproduce: `npm run e2e` (tools/e2e/e2e.ts, Edge headless). Expected: every scenario passes,
  console clean. Actual: 12 failed on console errors, two of them also on their own steps.
- Layer: test harness first, then the tests; app code once (focus after a keyboard reveal).
- Hypotheses: (1) the console errors come from the dev server, not the app: confirmed: Vite's
  dev client tried its HMR socket (blocked by the dev CSP) and the page had no favicon (404).
  `server.ws: false` (context7, Vite docs) did not stop the client: refuted as a fix. Serving the
  production build through `vite preview` under the release CSP removed both. (2) E2E-08 and
  E2E-11 checked before the UI had settled: confirmed: the old tab panel was still unmounting,
  and the detail keeps the current tab when the endpoint changes, so `.overview` never came.
  (3) E2E-06 pressed Enter on a disabled Download button while the report was re-fetched:
  confirmed by naming each step in the failure.
- Root cause: a harness serving dev tooling into the page, and waits that raced the UI.
- Fix: `startProductionHarness` (build + preview) for e2e; `public/favicon.png` linked from
  index.html; waits on the real conditions (detached value, tab list, enabled button). Found
  on the way and fixed in the app: after a keyboard reveal focus fell to the page; it now goes
  to Hide (unit test added). Commit: the C9.9b commit.
- Recognize it next time: e2e runs the production build; wait for the state, not a selector
  that may already be there or never come.

## 2026-12-03 · C10.6c · A hostile-input timing test missed its budget during verify
- Reproduce: `npm run verify` while the production preview, the dev server and two headless
  browsers ran. Expected: all pass. Actual: `segmentPatterns.test.ts` "classifies
  100,000-character segments within a few milliseconds each" took 5.09 ms against a 5 ms limit.
- Layer: test environment (machine load); the engine was not touched by the change (Tabs).
- Hypotheses: (1) load from the servers and browsers: confirmed: the file passed 3 of 3 runs
  alone, then verify passed with the browsers closed. (2) a regression in classifySegment:
  refuted: no engine file in the diff.
- Root cause: a wall-clock budget measured on a loaded machine.
- Fix: none to the code; verify re-run with the browsers closed. Commit: the C10.6c commit.
- Recognize it next time: close the trace browsers and preview before `npm run verify`.

## 2026-12-03 · C11.6 fix · The release app exited at start after the WebView2 environment change
- Reproduce: `npm run tauri build`, then start `src-tauri/target/release/api-archaeologist.exe`.
  Expected: the window opens and old minidumps are deleted. Actual: the process ended within
  5 s, no window, dumps untouched.
- Layer: Tauri shell (`setup` hook, `src-tauri/src/webview_env.rs`).
- Hypotheses: (1) COM not initialised when `setup` creates the environment: confirmed: the
  `--debug` build printed "Failed to setup app: error encountered during setup hook:
  CoInitialize has not been called. (0x800401F0)". (2) `wait_with_pump` failing before the
  event loop: not reached. (3) Tauri rejecting a shell-made environment: not reached.
- Root cause: wry calls `CoInitializeEx` before it creates its own environment; the shell now
  creates the environment earlier, in `setup`, before wry has run.
- Fix: `CoInitializeEx(COINIT_APARTMENTTHREADED)` at the start of `webview_env::create`, as wry
  does (result ignored, never uninitialised). The debug build then stayed up until killed, and
  the release exe started and deleted the dumps. Commit: the ADR-0040 fix commit.
- Recognize it next time: WebView2 work in `setup` runs before wry has touched COM.

## 2026-12-03 · C11.6 · E2E-14 failed now and then on the Key popover
- Reproduce: `npm run e2e`. Expected: E2E-14 passes. Actual: 1 run in 3 failed at "dark Key
  popover" with axe `aria-hidden-focus` (serious) on Base UI's `data-base-ui-focus-guard` spans.
  A loop of 40 Ctrl+L opens, each audited as soon as the dialog appeared, failed 22 times.
- Layer: test harness (`tools/e2e/a11y.ts`, the settle step before axe); the app was not changed.
- Hypotheses: (1) axe runs on the popup's first frame: confirmed: `.pop[data-starting-style]`
  holds opacity 0 for one frame, and a shortcut-opened popover has no transition, so
  `document.getAnimations()` was empty and the settle step returned at once. axe's
  `focusable-modal-open` check only excuses the aria-hidden guards when it sees a dialog
  visible on screen; holding the attribute reproduced the finding each time. (2) Base UI
  rendering guards without a dialog: refuted: the settled popover passed every time.
- Root cause: the settle step waited for running animations only, not for Base UI's starting
  and ending frames.
- Fix: the settle step also waits, frame by frame, until no `[data-starting-style]` or
  `[data-ending-style]` element is left (2 s cap kept). The loop then failed 0 times in 60, and
  `npm run e2e` passed 3 runs of 3. Commit: the E2E-14 settle fix.
- Recognize it next time: an axe finding that only appears on an overlay audited right after
  it opens is a first-frame sample, not a defect.
