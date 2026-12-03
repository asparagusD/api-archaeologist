# Progress

Tick an item in the same commit that completes it (atomic-commit skill). Planned hours are set
when a chunk starts; if actual time runs more than 50% over, cut from the safe-to-cut list in
CLAUDE.md and record the cut under the chunk.

## C0 foundation

Time: planned 1.5 h / actual ≈ 0.9 h measured (first commit 15:26 to close 16:18, 2026-12-01,
UTC+6); spec drafting and C0 planning before the first commit were not timestamped, and the
measured span includes waits on the owner for repo visibility, push permission and the restart.

Commit-message errata (pushed history is not rewritten):

- `a00d883` (C0.2): notes are under "Notes (versions):" instead of "Notes:".
- `11aae8d` (C0.4 fix): no "Alternatives:" or "Notes:" sections. Alternative considered:
  setting Playwright MCP `--output-dir` outside the repo; rejected because ignoring the
  default folder keeps the `.mcp.json` command as documented.
- `eefd553` (C0.3, 82 chars) and `2773f2b` (C0.7a, 74 chars): headers exceed 72 characters;
  both are the headers given verbatim in the briefs.

- [x] C0.1 environment + repo
- [x] C0.2 design skills
- [x] C0.3 MCP servers + reviewer
- [x] C0.4 repo graph
- [x] C0.5 CLAUDE.md + workflow skills
- [x] C0.6 decision-record skill
- [x] C0.7 guardrails + logs

## C1 system design

Time: planned 1.5 h (the closing brief's figure; 4 h had been written at C1.1) / actual ≈ 0.5 h
measured by timestamps, first C1 commit 16:26 to the merge `f84bca8` at 16:56, 2026-12-01,
UTC+6. Not measured: the chunk kickoff, fact checks and reviews before the first commit. No cuts.
Closed by PR #1 (merged with `--merge`, branch deleted).
Gate: G0

G0: PASS (2026-12-01). Seven pre-mortem risks, three review weak points and thirteen
inconsistencies were all fixed in the gate commit; record in `docs/architecture/G0_REVIEW.md`.

- [x] C1.1 architecture + spec amendments
- [x] C1.2 data model + policy
- [x] C1.3 threat model
- [x] C1.4 decisions D1–D8 and ADRs
- [x] C1.5 test strategy
- [x] C1.G gate G0

## CD1 Claude Design

Time: planned — / actual —

- [x] CD1.0 references
- [x] CD1.1 directions and choice
- [x] CD1.2 full system
- [x] CD1.3 craft and motion
- [x] CD1.4 critique
- [x] CD1.5 handoff summary
  - Time: planned 1.5 h / actual ≈ 0.25 h by the machine clock (`date`: 15:10 to 15:22 BST on
    2026-12-02, before PR and CI). Cuts: none.

## C2 scaffold

Time: planned 1.75 h (the closing brief's figure; 3.5 h had been written at C2.1) / actual
≈ 3.9 h measured by timestamps (UTC+6): C2 kickoff ≈ 17:00, just after C1 closed at 16:56 (the
scaffold was generated at 17:02), to the merge `09d58a0` at 20:51 on 2026-12-01. 122% over the
brief's figure. Where the time went: work added inside the chunk (the parse-memory spike moved
in from C2.4 and measured twice, ASCII and non-ASCII; two decisions with second opinions,
ADR-0010 and ADR-0011, the second reversing the brief's bridge plan after a spike), dependency
age audits of every npm package and crate, and two CI runs of ~11 min each.
Cuts: none. The overrun was measured at the close, and no safe-to-cut item belongs to C2 (the
README demo, animation, title bar, JSON Schema toggle, MSI, extra detectors and header
parameters are all later chunks). For C3: split subchunks at ~200 lines by default.
Closed by PR #2 (merged with `--merge`, branch deleted).

- [x] C2.1 Tauri scaffold
- [x] C2.2 security baseline
- [x] C2.3 verify gate
  - Revisit 2026-12-13 (ADR-0010): upgrade eslint's cross-spawn to the newest 7.1.x that is two
    weeks old that day (`npm update`, after reviewing its diff); remove the C2.6 audit exception.
    ADR-0044 (C11.10): the exception now ends 2026-12-31 as a fallback; the plan is unchanged.
- [x] C2.4 worker skeleton + platform port
  - The parse-memory spike (ADR-0003, G0 P3) moves to C2.5: it needs the `large-synthetic`
    generator that C2.5 adds to the fixture builder.
- [x] C2.5 CLI + fixture builder
- [x] C2.5b parse-memory spike (moved from C2.4; ADR-0003, G0 P3): `large-synthetic` generator,
  release-build measurement harness, results and findings in `docs/BENCHMARKS.md` (up to
  499.5 MB imports on M1; ~6× file size with non-ASCII text; 8 GB machine still unmeasured, C3)
- [x] C2.6 CI
  - First run green on `ab7c9ad` in 10 m 34 s (Node 22.23.5, rustc 1.100.1, all 7 verify steps):
    https://github.com/asparagusD/api-archaeologist/actions/runs/46662326618
  - CI's `stable` Rust floats (1.100.1, released 2026-11-25) while local is 1.99.1; pin the
    toolchain (`rust-toolchain.toml`) if the two ever disagree on fmt or clippy.
  - The CI dependency audit with the scoped, expiring cross-spawn exception (ADR-0010) landed in
    C11.3 (`npm run audit`, tools/audit/audit.ts). Still open: a lockfile age check (C2.1
    DEBUG_LOG entry), with the cross-spawn upgrade (planned 2026-12-13, by 2026-12-31 at the latest,
    ADR-0044).
- [x] C2.7 desktop MCP access: decided in ADR-0011 as the WebView2 DevTools endpoint
  (`webview-cdp` + `npm run tauri:dev:cdp` / `desktop:cdp`) instead of a bridge plugin; the
  `webview-cdp` server needs approval after the next Claude Code restart

## C3 HAR ingest

Time: planned 1.75 h (the closing brief's figure; 6 h had been written at the C3 kickoff) /
actual ≈ 2.3 h measured by timestamps (UTC+6): C3 kickoff ≈ 20:55, just after C2 closed at
20:52, first C3 commit `963875f` at 21:06, gate record `33a9f55` at ≈ 22:30, merge `be88ec0` at
23:15 on 2026-12-01. 33% over the brief's figure, under the 50% cut threshold: no cuts. Where the
time went: the browser and desktop checks of every fixture (C3.4, C3.5), the release build and
benchmark runs (C3.G), two CI runs of about 3 min each, and the closing MCP checks (context7
for JSON.parse and structured clone; chrome-devtools heap snapshots: the UI heap grew 2.2 to
2.8 MB on a 50 MB import and holds no capture host).
Closed by PR #3 (merged with `--merge`, branch deleted).
Gate: G1

G1: PASS (2026-12-01), against the C3.G checklist:

- Mutation property test (`tests/property/normalizeEntry.test.ts`): 1,000 runs on seed
  20261201 pass; no counter-example was ever found, so none had to be kept; the coverage check
  confirms the generator reaches kept, skipped, warning and info outcomes.
- Fixture predictions (`tests/fixtures/ingest.test.ts`, `predictions.ts`): minimal,
  spec-examples, malformed-entries, messy and hostile each open with exactly their predicted
  counts and diagnostic groups with find numbers; a prediction exists for every registered
  fixture.
- Hostile `__proto__` / `constructor` / `prototype` keys at creator, entry and request level and
  as header, query and form names: Object, Array and Function prototypes are unchanged after the
  import (asserted), the names stay data, no canary reaches the summary.
- `large-synthetic` 10 MB and 50 MB, release build: read / parse / normalize / total times and
  renderer peak memory in `docs/BENCHMARKS.md` (50 MB: 518 ms total, renderer +207 MB). During
  the 50 MB import the UI thread's longest task was 13 ms (chrome-devtools trace of the
  production browser build); the 451 ms parse-and-normalize task ran on the worker thread.
- `git grep -n "console\." -- src/engine src/worker`: no matches.
- Two imports in a row share nothing: `src/worker/sessions.test.ts` (second summary equals a
  fresh open, first worker terminated, late replies dropped), plus the C3.4 browser and C3.5
  desktop runs that imported files back to back.

TEST_STRATEGY's G1 lists more than the C3.G checklist; these are open and owned as stated:

- §9.1 "malformed JSON body kept and labelled": body classification is C6.1
  (`classify-body.test.ts`); the engine reads `content.text` but does not label bodies yet.
- Three recorded extra seeds for the property test, and a whole-file ingest property test:
  next property work (C4 or the C11.2 performance pass).
- `supportedFileBytes` measured up to 500 MB on the full pipeline and on a constrained
  machine, and the forced out-of-memory recovery test (ADR-0001, ADR-0003): C11.2; the policy
  keeps its 100 MB placeholder until then.
- Desktop drop (the picker was checked in C3.5): next desktop check (C9.2 import experience).

- [x] C3.1 model types
- [x] C3.2 read + limits
- [x] C3.3 normalize entries (a: request side, b: response side and property test)
- [x] C3.4 evidence store + sessions
- [x] C3.5 plain import screen
- [x] C3.G gate G1

## C4 endpoints

Time: planned 1.75 h (the closing brief's figure) / actual ≈ 0.8 h measured by timestamps
(UTC+6): C4 kickoff just after C3 closed at 23:15 on 2026-12-01, first C4 commit `6feb674` at
23:26, gate record `70348f9` at 23:55, merge `9692410` at 00:02 on 2026-12-02. Under plan: no
cuts. Where the time went: three decision records with second opinions (ADR-0012, -0013, -0014),
the real-world capture and its review in C4.G, one CI run of about 3 min.
Closed by PR #4 (merged with `--merge`, branch deleted).
Gate: G2

- [x] C4.1 URL + origin
- [x] C4.2 traffic classes
- [x] C4.3 segment patterns
- [x] C4.4 sibling evidence + naming
- [x] C4.5 grouping
- [x] C4.G gate G2

G2: PASS (2026-12-01), against the C4.G checklist:

- SPEC Feature 2 examples and the never-merge table (`normalizePaths.test.ts`, `group.test.ts`):
  all pass. Entry-order property: 1,000 runs on seed 20261204 in the suite, plus 500 runs each on
  seeds 20261201, 7, 424242 and 99991 (throwaway script, same property): all pass.
- Accounting: for minimal, spec-examples, messy, malformed-entries, hostile and the real-world
  capture, entries in candidates + excluded entries = kept entries, each entry in exactly one
  place, and no original path appears under two candidates.
- False-merge audit, every multi-path template with its original paths: spec-examples
  `/users/{id}` (123, 456: N3, 2 values), `/products/{id}` (100, 200 N3; 987654 N2), `/users/{id}`
  on another origin (12345 N2, a UUID N1), `/people/{id}` (1, 2: N3); messy `/messy/{id}` (1–6:
  N3, 6 values). Each is the final segment with 2+ distinct integer values, or an N1/N2 segment,
  with every other segment identical (ADR-0005, A11). No false merge.
- Real world: a HAR recorded with headless Chrome from dummyjson.com, jsonplaceholder.typicode.com
  and petstore.swagger.io (read-only GETs; robots.txt allows them), kept in git-ignored
  `captures/`. 119 entries, 98 candidates; merges `/products/{id}`, `/users/{id}`, `/posts/{id}`,
  `/v2/pet/{id}` (N3) and `/user-attachments/assets/{id}` (N1). The second opinion found no false
  merge; the grouping rules hold. It found one fault in a rule, fixed in `398fdc1` with ADR-0014:
  `=`-padded tokens (6 rows) and a token with `.js` were printed in clear by the CLI.
- 10,000-id polling: `/poll/<n>` gives one candidate with 10,000 original paths; analyze took
  0.5 s for 20,000 entries.

Open findings, owned as stated (rules followed as written, not changed here):

- Under-merging of a short integer that is not the last segment (`/posts/1/comments`,
  `/posts/2/comments`; 10,000 `/jobs/<n>/status` polls give 10,000 candidates). SPEC F2 requires
  it; the "Revisit when" of ADR-0005 now has real cases. A sibling-evidence rule for such segments
  needs a spec amendment and decision record: owner C9 (list usability) or an earlier amendment if
  C5.5 row caps make it urgent.
- `GET /` documents are `static-asset` (A3 lists `document`) and hidden by default; status `-1`
  (Playwright's blocked request) reads as status-unknown, not no-response (ADR-0004). Both follow
  their rules; revisit with the UI copy in C9.
- A UUID inside a file name (`<n>-<uuid>.png`) is not opaque under A20: C5.4 decides.
- TEST_STRATEGY's G2 also lists `realistic-shapes` grouping goldens and the `view.*` caps under
  10,000-id polling: the fixture and goldens belong with the golden harness (C7), the caps with
  the Safe rows (C5.5); both are recorded here so neither is dropped.

## C5 params + redaction

Time: planned 2.0 h (the closing brief's figure; 2.5 h had been written at C5.1) / actual ≈ 1.5 h
measured by timestamps (UTC+6): C5 kickoff just after C4 closed at 00:02 on 2026-12-02, first C5
commit `85c866e` at 00:23, gate record `d130d46`, close fix `980029a` at 01:30, merge `07da6e2` at
01:35. 25% under plan: no cuts. Where the time went: three decision records with second opinions
(ADR-0015, -0016, -0017) and the review-driven coverage changes in C5.4, a vendor-prefix check
against official pages, splitting large subchunks (C5.2, C5.4, C5.5), the canary harness, and one
CI run of about 3 min.
Closed by PR #5 (merged with `--merge`, branch deleted).
Gate: G3

Commit-message errata (pushed history is not rewritten):

- `85c866e` (C5.1): the subject starts with a UTF-8 byte order mark, written by PowerShell 5.1's
  `Set-Content -Encoding utf8`; later messages are written without one.
- `f50359b` (C5.1): says ADR-0015 is 44 lines; it was 45 (one over the limit), fixed in the next
  commit.
- `d5865e9` (C5.4a): says "Policy 0.11.0 rows"; the rows were added without a version bump, so
  0.11.0 also covered C5.3's rows. C5.4b bumps to 0.12.0.
- `77817cd` (C5.5a): says "Policy 0.12.0 view rows"; the view rows were added without a bump. C5.5b
  bumps to 0.13.0.
- `daaf0dd` (C5.5c): holds only the deletion of `src/engine/types.ts`; `git add` stopped on that
  already-staged path and the commit ran anyway, so this commit alone does not build. The rest of
  C5.5c, which its message describes, is in the next commit.

- [x] C5.1 scalar types (ADR-0015, A23: one entry cannot narrow a type; withheld types marked)
- [x] C5.2 parameters (a: path and query; b: request headers with A21 grouping, cookie names)
- [x] C5.3 name rules (word match per ADR-0007 plus the whole name; accepted false positives and
  one known miss, `XAPIKey`, pinned in `names.test.ts`)
- [x] C5.4 value patterns + traversal (a: detectors; b: headers, cookies, URLs, query, form, text;
  c: JSON bodies; ADR-0016, A24)
- [x] C5.5 Safe view-models + reveal (a: safe.ts and builders; b: worker requests and reveal; c: UI
  imports only view types, ADR-0017)
- [x] C5.6 canary harness (35 canaries, 18 controls: zero leaks, zero over-redacted controls)
- [x] C5.G gate G3

G3: PASS (2026-12-02), against the C5.G checklist (checks run on `519d87f`; throwaway test files,
not committed):

- Canary harness on every registered fixture: minimal, messy, malformed-entries, spec-examples,
  hostile (its one canary) and secrets-everywhere (35 canaries, 18 controls) each ran through
  import, list, every detail, every entry's evidence and a reveal of every redacted field: 0
  leaks in every view-model and console call, 0 missing controls (no accepted exception needed),
  16 reveals, each returning only its own field's canaries, every revealable canary revealed.
- Snapshots and goldens: none are committed yet (no `__snapshots__`, no `tests/golden`). Canary
  strings in `tests/` sit only in fixture builders, their generated `.har` files and test inputs;
  the only assertions expecting one in output are the two reveal tests (A13, the single exception).
- Forced failures with a canary in the input, every message valid and canary-free: a non-JSON file
  (`invalid`, `not-json`, line 1 column 9); entries failing normalization (unparseable URL, missing
  method: `ready` with value-free `skipped` groups); a reveal of an unknown field and of an unknown
  entry (`refused`, `unknown-field` / `unknown-entry`).
- `git grep -n "console\." -- src/engine src/worker`: no matches.
- Import rules (ADR-0017): temporary type and value imports from `src/ui` and `src/state` into
  `src/engine/har`, `src/engine/policy` and `src/worker/handler` failed `graph:check` with
  `ui-state-engine-view-types-only` and `ui-state-worker-types-only`; removed, check green.
- Redaction report, secrets-everywhere, one pass over every entry's evidence (35 redactions):

  | Location | Rules (count) |
  |---|---|
  | request.header | header-name:authorization 1, header-name:proxy-authorization 1, name-term:apikey 1, name-term:accesstoken 1 (Referer), bearer 1, basic 1, key-prefix 1, all-cookies 2 |
  | request.cookie | all-cookies 1 |
  | query | name-term:token 1, jwt 1, opaque-hex 1 |
  | url | userinfo 1, opaque-segment 1, name-term:jsessionid 1, name-term:token 1, jwt 1, opaque-hex 1, name-term:accesstoken 1 (fragment) |
  | request.body | name-term:password 3, name-term:apikey 2, name-term:credentials 1, jwt 1, opaque-base64url 1 (key) |
  | response.header | all-cookies 1, name-term:idtoken 1 (Location), name-term:accesstoken 1 (Link) |
  | response.cookie | all-cookies 1 |
  | response.body | name-term:token 1, name-term:password 2 (XML, bare-key JSON) |

  Three canaries need no redaction because no view shows their place: the base64 body (state
  `binary`), `redirectURL` and the form params (the form text is shown, redacted).

TEST_STRATEGY's G3 also lists "every policy regex finishes on 1 MB adversarial strings within 50
ms": the detector tests use 100,000-character strings (the C5.4 brief's size), each under 50 ms; a
1 MB run belongs to the C11.2 performance pass, recorded here so it is not dropped.

## C6 schemas

Time: planned 1.75 h (the closing brief's figure; 2.0 h had been written at C6.1) / actual ≈ 0.85 h
measured by timestamps (UTC+6): branch created at 03:51 on 2026-12-02 (reflog), first C6 commit
`4a683e5` at 04:02, gate record `122d77e`, close fix `b20a7eb`, merge `1b083d5` at 04:41. About 50%
under plan: no cuts. Where the time went: three second opinions (plan review, ADR-0018, ADR-0019),
two Ajv limits isolated with the debug protocol, splitting C6.3 in three, the G4 hostile and
benchmark scripts, and two CI runs of about 4 min.
Closed by PR #6 (merged with `--merge`, branch deleted).
Gate: G4

- [x] C6.1 body classification (`schema/classifyBody.ts`; display still uses `safeBody`. Moved
  from C6.4 to C9.6: switching display to the classifier decodes base64 JSON bodies, which
  `secrets-everywhere` shows only as binary today, so it needs its own canary review)
- [x] C6.2 summary merge (`schema/summary.ts`; merge laws and order independence as properties)
- [x] C6.3 emit schema (a: `schema/emit.ts`; b: Ajv 8.20.0 dev-only, validity and soundness
  properties; c: ADR-0018, graph rules keeping Ajv and `tests/` out of `src/`; a `dist/` scan owned by C11). C7: Ajv skips `__proto__` in `properties`
  and throws on lone-surrogate names (DEBUG_LOG); the export validator must not be trusted there
- [x] C6.4 per-endpoint wiring (`schema/endpointSchemas.ts`, ADR-0019 stratified sampling,
  `view/schemaView.ts` and the `schemas` worker request, CLI schema counts and node support)
- [x] C6.G gate G4

G4: PASS (2026-12-02), against the C6.G checklist (checks run on `184f72a`; throwaway files in the
scratchpad and deleted test copies, not committed):

- Algebraic and soundness properties at 500 runs each, on seeds 20261206, 1, 7 and 424242 (copies
  of the two property files with `RUNS = 500`): 60 of 60 pass. Per seed: commutative, associative,
  `empty()` neutral and order-independent, each with policy and with tiny limits (8), and the
  soundness file (7: valid 2020-12 and every used sample accepted, order-independent, with both
  limits; the depth-cut and hostile-name cases; the pinned Ajv limits). The committed suites run
  1,000 runs on their own seeds.
- SPEC F6 rules → tests (all in `src/engine/schema/emit.test.ts` > "SPEC F6 rules", passing):

  | Rule | Test |
  |---|---|
  | 1 string, no format | "1: a string is a string; no format is inferred" |
  | 2, 3 integer, number | "2 and 3: integers and non-integers" |
  | 4, 5 boolean, null | "4 and 5: boolean and null" |
  | 6 object properties | "6: an object lists every observed property, sorted by name" |
  | 7 array items merged | "7: array items are merged from every element" |
  | 8 nesting | "8: nesting applies the same rules" |
  | 9 required (null counts) | "9: required when present in every sample (null counts) and in enough bodies" |
  | 10 missing → not required | "10: a property missing from any sample is not required" |
  | 11 oneOf; integer + number | "11: different types give oneOf; integer with number gives number" |
  | 12 empty arrays | "12: an array seen only empty has no items; empty arrays do not constrain items" |

  Both F6 examples (A5 form) and the one-body array case pass under "SPEC F6 examples"; limits
  under "evidence per node"; `userId` under "nothing invented".
- Output search, every committed fixture (hostile, malformed-entries, messy, minimal,
  secrets-everywhere, spec-examples) plus a gate-only hostile capture: 26 groups (19 inferred, 7
  unavailable), 156 schema nodes. In the serialized schemas: 0 `additionalProperties` (false or
  otherwise), 0 `format`, 0 `enum`. 8 `required` lists, each from at least 2 distinct bodies; 0
  from a single sample (each object node's body set checked).
- Hostile: the committed fixture plus a synthetic capture with real 5,000-deep JSON bodies,
  `__proto__`/`constructor` keys nested 20 deep and at the root, and a 12 MB JSON body. No
  exception. The 5,000-deep bodies are refused before parsing (chosen, not parsed: "1 parsed of 2
  sampled"); the 60- and 40-deep ones end in one `{}` node "depth limit reached" at depth 32; the
  12 MB body is `too-large`, unavailable; the `__proto__` chain is an ordinary property tree.
  `Object.prototype` and `Array.prototype` property names unchanged, `({}).polluted` undefined.
- Benchmark in `docs/BENCHMARKS.md` ("Schema summary and merge"): 10,000 medium samples
  summarize in 264 ms; a one-at-a-time merge fold takes 12.4 s (quadratic find-number lists), a
  balanced fold 190 ms with the same result; the app's path (100 samples per group, ADR-0019)
  1.7 ms. Not a G4 criterion; a balanced fold for any larger caller is owned by C11.2.
- Precision limits P1 (magnitude beyond 2^53) and P2 (fractions finer than a double; `1e400`
  overflows) documented in DATA_MODEL "Number precision limits" and pinned by the two passing
  tests in `classifyBody.test.ts` > "number precision limits (DATA_MODEL, pinned)".
- Standing gate checks: `npm run verify` green (649 tests), `graph:check` clean, canary harness 0
  leaks with schema requests included (C6.4).

## C7 exports

Time: planned 1.75 h / actual ≈ 1.45 h measured by timestamps (UTC+6): branch created at 04:44 on
2026-12-02 (reflog), first C7 commit `a3fb17e` at 04:53, gate record `d02ea96` at 05:57, close
fix `d13ae60` at 06:02, merge `e79e29c` at 06:11. About 17% under plan: no cuts. Where the time
went: the C7.4b browser and desktop checks (real save dialogs, the Chromium download limit),
three defects found by the new checks and fixed as their own commits (oneOf branch find numbers,
a zero-sample schema, a quadratic file-name trim), two ADRs with a second opinion, and two CI runs
(3.4 and 6.9 min). Closing run: the CLI (`--summary`, `--out` on spec-examples) and the plain
export screen in the browser build (shop origin, observed values on, reset after export), its
downloads byte-identical to the engine bundle (design/shots/browser/c7-close-export-run.png).
Closed by PR #7 (merged with `--merge`, branch deleted).
Gate: G5

- [x] C7.1 OpenAPI builder (a: `export/openapi.ts` frame, servers, paths, path parameters,
  observed responses, `export/evidence.ts` x-archaeologist, omitted counts; b: `export/openapiParts.ts`
  query and application-header parameters, A22 observedHeaders, request bodies, response content
  and schemas)
- [x] C7.2 JSON + YAML + validation (a: ADR-0021, validator dev-only with its graph rule; b:
  `export/serialize.ts`, ADR-0020 yaml 2.9.1, every fixture validates in both formats, U+2028/2029
  escaped by `visible()`, npm runtime allow-list with licences)
- [x] C7.3 Markdown (a: `export/encode.ts` Markdown encoders; b: `export/markdown.ts`, generated
  from the OpenAPI documents, type-skeleton examples, values only with the A7 option)
- [x] C7.4 export port + options (a: `export/bundle.ts`, `export/fileName.ts`, export canary suite;
  b: worker `export` request, platform adapters, Rust `save_export` with `allow-save-export` only,
  plain export screen; browser and desktop checks against the engine bundle)
- [x] C7.5 golden tests (fixtures two-origins and mixed-types, `tests/golden/out/` for four fixtures,
  `npm run golden:update` with a readable diff, traceability test, `analyze --out`; the
  traceability test found oneOf branches without find numbers, fixed first)
- [x] C7.G gate G5

G5: PASS (2026-12-02), against the C7.G checklist (checks run on `9b12849`; a throwaway
measurement script in the scratchpad, not committed). One defect was found during the gate and
fixed before the verdict: a JSON body that never parsed (hostile, 5,000 deep) was exported as
schema `{}` "inferred from 0 of 0 samples"; now no schema and "no body could be parsed"
(`9b12849`, DEBUG_LOG). C7.5 had already fixed oneOf branches without find numbers (`c75533e`).

- Validity: every fixture (8), every option combination (observed values and hidden classes on
  and off): 112 of 112 OpenAPI documents valid as 3.1 (`@seriousme/openapi-schema-validator`),
  56 JSON and 56 YAML; YAML parses to an object deep-equal to the JSON in every case
  (`tests/contract/openapiValid.test.ts`, 18 tests, every Schema Object also compiled strictly).
- Traceability 100%: `tests/contract/traceability.test.ts` (16 runs: 8 fixtures, hidden on and
  off) finds no operation, status, parameter, observed header, body or schema node without
  x-archaeologist, no find number naming an entry that does not show the item, and exported
  operations equal to the candidates that should be exported. Measured: 1,104 evidence items,
  1,548 find numbers, 0 pointing at a missing entry.
- SPEC F8 "do not invent" rules → tests (`src/engine/export/openapi.test.ts` unless named):

  | Rule | Test |
  |---|---|
  | Only observed hosts as servers | "lists only observed hosts as servers"; one per origin |
  | No authentication invented; header noted | "does not invent authentication: no securitySchemes or security, the header is noted" |
  | No endpoints invented | "does not invent endpoints: only candidates of the origin, one operation per method"; traceability (operations = candidates) |
  | No response codes invented, no `default` | "does not invent response codes and never adds default"; traceability (find numbers returned that status) |
  | No request bodies invented, never required | "adds a request body only when one was observed, never required"; traceability (bodies) |
  | No response schemas invented | "gives no schema to a non-JSON or absent response body"; "lists the observed media type with no schema and says no body could be parsed" |
  | Success not assumed | "does not assume success: an operation with only errors lists only those" |
  | Inferred marked in x-archaeologist and descriptions | "marks inferred information through x-archaeologist and in descriptions"; traceability |
  | Uncertainty kept, oneOf not simplified | "keeps uncertainty: conflicting types stay oneOf and Uncertain"; mixed-types golden |

- Canaries: `tests/canary/exports.test.ts`, secrets-everywhere, all three formats, all four
  combinations of real example values and hidden classes: 0 canaries in 12 files and 4 reports;
  with values on, only the four controls no export has a place for are absent (pinned);
  positive control catches a planted canary.
- Hostile Markdown (`analyze --out` on hostile.har): 21 headings, 10 table rows each with 7
  splitting pipes, 7 fences all closed, 0 HTML tags outside code. Excerpt:

  ````text
  ### `POST /a\u{202e}b/c\u{1}d`
  | `__proto__` | string | withheld (export option off) | 1 of 1 (all requests) | ... | Uncertain |
  | `X-Bidi` | string | withheld (export option off) | 1 of 1 (all requests) | ... | Uncertain |
  Content type `application/json`: 1 body observed. No body could be parsed (too deep or
  malformed JSON), so no schema was inferred.
  ```http
  POST /a\u{202e}b/c\u{1}d
  ```
  ````

  Structure with hostile strings in every position and values on: `markdown.test.ts` "hostile
  strings keep the structure" (4 tests).
- Determinism: 168 files (8 fixtures x 4 option combinations) byte-identical across two runs;
  goldens (30 files) byte-identical to the committed ones. Shuffled entry order (seeded
  permutation of log.entries, 7 fixtures with 2 or more entries): Markdown byte-identical and
  OpenAPI identical once find numbers are mapped back through the permutation; find numbers are
  positions in the file by definition (A9), so they are the only bytes that change. Limits of
  this check: no fixture reaches the find-number cap (20) or the sampling cap (100), where the
  first numbers and the sampled windows depend on file order by design (ADR-0019).
- Capabilities: `src-tauri/capabilities/main.json` grants exactly `allow-save-export` (the
  C7.4b permission, generated from `AppManifest::commands(&["save_export"])`); no dialog:* or
  fs:* permission; one capability file; `tests/config/capabilities.test.ts` pins it.
- Other G5 rows (TEST_STRATEGY): injection parse-back in `serialize.test.ts`, `encode.test.ts`
  and `markdown.test.ts`; path keys: 0 collisions across all 168 files, and traceability would
  fail on any operation lost to a collision (the builder's collision guard has no test of its
  own: no capture making two templates collide was found); desktop check of `save_export`
  (dialog per file, cancel, overwrite question, files equal to the engine bundle) in C7.4b.
- Standing checks: `npm run verify` green (840 tests), `cargo test` 3 passed, `graph:check` clean.

## C8 design system

Time: planned 2.5 h (the closing brief's figure; 7 h had been written at the C8 kickoff) /
actual ≈ 3.7 h measured by timestamps (UTC+6): from the CD1 merge at 15:27 to the C8 merge at
19:09 on 2026-12-02. Over by about 1.2 h: the C8.5 desktop checks, the C8.7 critique, and a CI
failure red since C8.2b that went unnoticed until the PR (three CI rounds to isolate it).

- [x] C8.1 references + context
  - Impeccable `init` ran without an interview (CLAUDE.md: never stop to ask); inferred facts
    are marked in `PRODUCT.md`. Design hooks stay off (ADR-0025).
- [x] C8.2 tokens + fonts
  - C8.2a: Tailwind v4 mapped to OKLCH tokens, contrast and token tests, lab token page
    (ADR-0026). C8.2b: bundled fonts and THIRD_PARTY_NOTICES.md, theme preference applied
    before first paint, localStorage limited to that one value (ADR-0027).
- [x] C8.3 line grammar + primitives
  - C8.3a: grammar wrappers (level-driven), withheld, pie, find number, chips, status bar,
    progress; grammar check in lint. C8.3b: buttons, search, checkbox, switch, segmented,
    tabs on Base UI (ADR-0028). C8.3c: tooltip, popover, dialog, toast, banner.
  - For C8.5 (found in the C8.3c desktop check): in a minimised Tauri window WebView2 still
    reports the page visible and focused (DevTools attached), so Base UI never pauses a toast
    and it leaves after 4 s unseen. C8.5 adds a window-focus signal from the platform port
    (Tauri focus events) that pauses the Toaster.
- [x] C8.4 motion language
  - Motion tokens by purpose in tokens.css and src/motion/tokens.ts, one reduced-motion rule,
    MOTION.md rules and tooling, CSS motion checks; no library (ADR-0029). Helpers: play,
    usePresence, flip/flipRows, skippable, useReducedMotion; lab Motion page. No spring tokens:
    no storyboard uses one. One commit as the subchunk prompt asked (over the ~200-line guide).
- [x] C8.5 shell + title bar
  - C8.5a: shell (title bar, resizable sidebar, detail, Key strip with status line), app inside
    it, lab #shell with sample view-models; checked with Playwright at 1024x640 and 2560x1440.
  - C8.5b: custom title bar (ADR-0030, supersedes ADR-0008's frame default): decorations off as
    the one switch, window buttons and drag through the platform port, eight explicit
    permissions; toasts hold while the desktop window is unfocused (the C8.3c finding). The
    windows-mcp desktop check passed on Windows 11; no fallback to the native frame was needed.
    Windows 10, Narrator and 150 % scaling are not verified (docs/TEST_REPORT.md). Forced
    colours had erased the line grammar, the current tab and the pressed toggle: fixed.
- [x] C8.6 design-language skill + screenshots
  - C8.6a: design-language skill (75-line body), DESIGN.md refreshed from the code, loaded by
    CLAUDE.md and design-review.
  - C8.6b: playwright-core 1.65.1 driving the installed Edge; `npm run shots` (50 files in
    about 15 s, 5 committed in docs/screenshots/) and `npm run e2e` (spec-examples: 8
    endpoints, 4 OpenAPI JSON downloads, no off-host request).
- [x] C8.7 critique 1
  - 20 findings in docs/design/CRITIQUE-1.md: 7 design fixes (C8.7a-g, one commit each) and one
    tooling fix (the harness's own Vite cache); the rest deferred to C9.3/C9.4 or rejected
    after measuring.

## C9 explorer

Time: planned 3.25 h (the closing brief's figure; 8 h had been written at the C9 kickoff) /
actual 3.7 h (2026-12-02, 19:09 after the C8 time record to 22:51 after the merge, +06:00)

- [x] C9.1 store + client
  - `src/state/`: hand-written store (ADR-0008 option B, no dependency), selectors, React hook;
    App's import flow reads it. One commit over the ~200-line guide, as the subchunk brief asked.
- [x] C9.2 import experience
  - Empty screen, drop-over, keyboard path, privacy line and the C10.5 demo slot (a still drawing
    of the three steps; the handoff's 12 s loop has no storyboard). Import view from the worker's
    real phases: a `group` phase and a diagnostics count on normalize progress were added to the
    engine and protocol. Progress is the handoff's solid fill, not ranging-pole bands (dropped in
    CD1.3). The summary and export stay as plain placeholders until C9.3 to C9.8. Not built here:
    the ask before reading a file above 100 MB (the copy says what happens instead) and S02b
    (a failure keeps the phase rows): both to C9.9. One commit over the ~200-line guide, as asked.
- [x] C9.3 sidebar
  - C9.3a: virtualized endpoint list (ADR-0031, TanStack Virtual 3.14.26), rows, origin groups,
    keyboard cursor.
  - C9.3b: search over method, path, original paths and origin (Ctrl K, Ctrl F, /; Escape
    clears), origin select, method and traffic-class toggles with counts, four sorts, the
    no-matches state. 2,000 endpoints: 16-24 ms per keystroke, worst 35 ms, production build
    (BENCHMARKS.md). Not built: the worker `search` request for rows whose original paths pass
    view.maxSearchPathsPerRow (searchTruncated); owner C9.9. The C4 short-integer under-merging
    finding stays as SPEC F2 requires: the virtualized list holds 10,000 rows (ADR-0031).
- [x] C9.4 overview
  - Header (serif template with its grammar, chain hidden below 1280, evidence line, readouts:
    requests, status distribution, median HAR time only when entries carried a time), seven
    numbered tabs (Alt+1…7; Overview built, the rest say they are not in this build), Overview
    (template rules in words with k of n, possibly dynamic segments and why, responses, captured
    bodies, traffic class and its rule, authorization counts, original paths with find numbers),
    and the no-selection view (context line, section drawing). Engine: the detail gained the
    Overview fields; rows gained dynamicSegments (now drawn dotted in the list, replacing C9.3's
    use of the Uncertain template level for "possibly dynamic"). Median, not mean: the engine
    keeps min, lower median and max, all observed values.
  - Correction to C9.3b: "the virtualized list holds 10,000 rows" was not measured then; it is
    now (EndpointList.test.tsx, 10,000 rows, a window of under 80 options).
- [x] C9.5 parameters + headers
  - Parameters: one sortable table (path, query, application headers; browser-set headers in a
    counted fold, A21), A8 note instead of Authorization and Cookie rows, type through its
    level, presence pie with k of n, values (withheld hatched) expanding in place, first find
    number, level in words. Headers: request (grouped) and response tables. Engine: response
    header names with values and presence; no A21 group claimed for them (the A21 list is about
    request headers). The "in every sample" / "seen once" labels of S03b are not drawn: the pie
    and k of n carry the same fact without implying a required parameter.
- [x] C9.6 bodies + schemas
  - C9.6a: Request and Response tabs with a lossless body viewer (JSON re-indented by token,
    never parsed into values), reconstructed heads, notices for every body state, virtualized
    lines (20,004 lines scroll at 13-16 ms a frame, no long task). C6.1's deferral (show bodies
    through the classifier, so base64 JSON decodes) stays open: bodies still come from safeBody,
    base64 shows as binary; it needs its own canary review (owner C9.9).
  - C9.6b: Schema tab: an ARIA tree from the schema view (types by level, unions plainly,
    presence pies, notes in words, withheld key counts), sample-limit and view-limit notes, the
    no-schema state with its reason and See the bodies, and the JSON Schema of the tree with Copy
    (safe-to-cut 4 kept: the chunk is within its time). The JSON Schema view is projected from
    the tree in the UI; the export's own schema adds x-archaeologist notes.
- [x] C9.7 evidence + reveal
  - C9.7a: Evidence tab: the endpoint's requests as strata newest first (find number, the HAR's
    own clock as written, status, HAR time, redacted path), paged by view.maxEntryIdsPerView
    through a new `strata` request so any endpoint stays reachable; Jump to a find number; the
    selected entry's redacted request and response; original paths and the endpoint's
    diagnostics (first 6, then Show all). Rows are named Observed once, the grouping by its claim.
  - C9.7b: Reveal original value on every withheld header value and observed parameter value
    the worker names a field for: a pointer hold of policy.reveal.holdMs with a ring, or Enter
    or Space and a confirm step; the value only in that component's state; hidden after
    policy.reveal.autoHideSeconds (paused while hovered or focused), on Hide, window blur, a
    hidden page, endpoint, session or tab change. The status line counts this session's
    reveals. The cover wipe is C10.4; body values (JSON, form) carry no field reference and
    stay bars without a reveal (owner C9.9 with the worker's field list).
- [x] C9.8 export dialog
  - The designed dialog replaces the plain C7.4 screen: Ctrl E and Export open it, Escape and
    Cancel close it, focus returns to Export. Origins (none chosen while several), formats,
    "Include real example values" off on every opening and after every export with a plain
    warning, hidden traffic, the engine's report for those choices, the destination in words,
    then each file's outcome with Try again for the rest. ADR-0032 keeps one native Save dialog
    per file (it asks before replacing); a cancel now stops the export. Dropped from S04a/S04b:
    the folder field and Open folder (no opener).
- [x] C9.9 states
  - C9.9a: the Key as a popover (Key button and Ctrl L; it can hide the strip) and a reference
    page with live examples; No endpoints discovered with the entries not used and why; the
    unsupported-traffic notice; the diagnostics panel (from the title bar's skipped count, the
    no-selection page and the no-endpoints page), which replaces the C3.5 summary list. Copy
    reviewed against the copy rules and impeccable's clarify guidance.
  - Open finding (A3): endpoints labelled unsupported (WebSocket, GraphQL) are exported like any
    other, though A3 says "reported, never analysed". The notice states today's behaviour;
    excluding them from exports, or amending A3, needs a decision: owner C11 (before release).
  - C9.9b: `npm run e2e` rewritten as 13 scenarios against the production build (the main flow
    and the reveal by keyboard, every empty and error state, exports without secrets, no request
    off the local server); docs/TEST_REPORT.md started (SPEC §9: 37 PASS, 5 PARTIAL, each named;
    13 e2e and 11 desktop checks). The desktop check confirmed what ADR-0032 had from sources
    only: Windows asks before replacing a file, and a declined replace stops the export.
  - Erratum (C9.8): `npm run e2e` still drove the removed C7.4 screen after cf0a1c0 and was not
    run then; it failed until this rewrite.
- [x] C9.x close
  - Self-review fix: the canary harness did not send C9.7a's `strata` request; it now pages
    every endpoint's strata and jumps to a find number, with a positive control (raw URL in a
    strata page is caught). No leak found.

## C10 motion and craft

Time: planned 2.75 h (the closing brief's figure) / actual 4.4 h (2026-12-02, 22:50 after the C9
time record to 2026-12-03 03:14 after the merge, +06:00), 60% over. No cut from the safe-to-cut
list: the overrun came after the planned work was done (the first G6 run failed, C10.8 and the
re-run, then the close's MCP and desktop checks), when nothing on the list was left to build in
C10; cutting a shipped item would not have recovered the time.
Gate: G6

- [x] C10.1 motion plan
  - docs/design/MOTION_PLAN.md and ADR-0033: find-animation-opportunities sweep reconciled with
    the storyboards. Refused against the handoff: selection travel, sidebar and table sort FLIPs.
    Added: switch thumb; a root pointer/keyboard gate for input-driven transitions. G6 wording
    now allows the 120 ms reduced-motion crossfades.
- [x] C10.2 excavation
  - Phase rows are strata: the cover with the live count lifts when the worker reports the
    phase done (CSS transition on real state) and uncovers the phase's record; the fill moves
    per event. Finish: the last frame of the import view lies over the whole body and lifts while
    the first 8 rows settle; 850 ms on a timer, any key or click ends it, clicks pass through; a
    new import, a cancel or a closed session ends it at once. Reduced motion: 120 ms crossfades,
    the fill jumps, rows at once. Tokens added: `--dur-fill`, `--lift`.
  - Not built: the storyboard's "counter ≤ 4 per s" (counts change once per frame, as the store
    batches them); left for the C10.6 review. "Analysing" stays "Grouping", the worker's phase.
- [x] C10.3 reconstruction
  - Plays in the Overview on an endpoint's first opening in a session (ADR-0034 supersedes
    ADR-0033's switch; no switch built): up to three Safe paths that line up with the template,
    lowest find number first, slide together, crossfade into the parameter names, and the frame
    of the template claim's level is uncovered in two strokes; 620 ms, WAAPI through play, any key
    or click skips without swallowing it. Reduced motion: the resting block fades in once.
    `--dur-outline` is now 150 ms (one stroke). Resting block: template with its frame, the count
    with level and k of n; the original paths list is unchanged.
  - Erratum (C10.2): its motion trace ran under reduced motion (the chrome-devtools browser
    reports it); re-traced with motion on, BENCHMARKS corrected.
- [x] C10.4 micro-interactions
  - C10.4a: input gate (data-input pointer|keyboard); press travel, switch thumb slide, ink-layer
    fills, check mark fade, loading fade; disabled checked checkbox keeps a faint fill.
  - C10.4b: tab underline as Base UI's indicator (slides only after a pointer tab change); the
    selection travel on click or Enter (ADR-0035 supersedes ADR-0033 on it and on the list sort).
  - C10.4c: tooltip, popover, dialog, scrim and toast on Base UI's starting and ending styles;
    toasts stacked by Base UI offsets on transform.
  - C10.4d: copy confirmation (icon crossfade, "Copied" 1.5 s after the real write), filter
    toggle fill, the sidebar sort FLIP (pointer, 40 or fewer), the table chevron turn, the
    reveal hatch wipe. Not animated on purpose: the re-hatch (the value leaves the DOM at once).
  - Not used: `/impeccable animate` or `delight`: MOTION_PLAN gives no moment in this group a
    delight budget.
- [x] C10.5 Stageshow demos
  - C10.5a: the empty screen's slot plays a hand-built loop (about 10 s; ADR-0036 supersedes
    ADR-0033's once-only demo): DevTools Network, the HAR menu, the download, a drag onto the drop
    area. Pause holds it; hidden or off screen unmounts it; reduced motion renders only the still;
    the loop driver is a lazy chunk. Step 3's copy now uses the real menu wording (Chromium
    "Export HAR (sanitized)…", Firefox "Save All as HAR"). Kit not vendored (second opinion).
  - C10.5b: `npm run demo:readme` films the real app (production build, real worker, a synthetic
    shop.example.test capture built in the tool): drop-over, endpoints, the {id} reconstruction,
    the Cookie withheld in Request, the Export dialog. Writes docs/media/demo.png and a 13-frame
    APNG (12.9 s, 0.86 MB, dependency-free writer). Lives in tools/; a test and a graph rule keep
    it out of src/; the production build has no trace of it.
- [x] C10.6 motion review
  - Done: improve-animations audit (static: no finding beyond settled decisions); reduced-motion
    walk of every screen (instrumented: every transition, keyframe and WAAPI call, with the
    element's real movement); 2,000-endpoint traces (BENCHMARKS, Motion review); 15
    interruptions with a per-frame jump sampler. Fixed: C10.6a demo still glided, C10.6b travel
    restarted mid-flight, C10.6c old tab panel (and a revealed value) drawn a frame after the
    tab change, C10.6d centred dialog jumped when its content grew.
  - review-animations (run by the owner): two findings, fixed: C10.6f the Key popover rose away
    from its trigger (now scales from Base UI's --transform-origin); C10.6g the strata lifts
    started on ease-in-out (now ease-out). Re-review: Approve. Kept by decision: the selection
    travel on every click (ADR-0035), the 1 px press travel (handoff), the reveal ring under
    reduced motion (a timer, MOTION.md).
- [x] C10.7 critique 2 + polish
  - docs/design/CRITIQUE-2.md: primitives measured at 4x (all match the handoff); Impeccable
    critique as two isolated assessments (28/40), detector `[]`, taste anti-patterns clean;
    an independent second opinion. Fixed (C10.7a-k): chip column, 1/1 pie, claim counts,
    status strip, spec ids in copy, the path chain, export wording and origin counts,
    withheld path values hatched, the open Key's fill, one-line names. Deferred with reasons:
    the §5.3 secrets opt-in (product gap), corner-mark visibility and the palette (handoff),
    and the minors listed. Commit faa2de0 carries the wrong message (C10.7e's); it is C10.7f.
  - Final screenshots: docs/screenshots/ (six files, the Explorer, Export, Key, 1024, grammar 4x).
- [x] C10.G gate G6
  - C10.Ga: the gate's token search found durations in src/ui (the demo's frame holds, the
    reveal's "fetching" delay and countdown tick) and three `border-radius: 50%` circles. Moved to
    src/motion/timing.ts and `--r-round`; tokens.test.ts now fails on either. Kept outside: the
    download revoke delay in src/platform/browser.ts (browser plumbing, not design).

G6: FAIL (2026-12-03) the independent sign-off answered "distinctive: yes, finished: no" with
concrete visible defects (below). Checks run on `52542d4`:

| Check | Result | Evidence |
|---|---|---|
| Line grammar | Pass | `lint:grammar` (C8.3a check): "grammar check OK"; no dashed, dotted or hatched mark outside the five grammar files |
| Tokens | Pass after C10.Ga | search of src/ for colour literals, durations and radii outside src/styles and src/motion: only colour-maths helpers in src/lab/color.ts and the platform revoke delay; tokens.test.ts enforces it |
| States | Pass with a gap | `npm run shots`, lab-controls in both themes: buttons (4 kinds), search, checkbox, switch, segmented show default, hover, active, focus, disabled, loading ("instant: no loading" where none). Gap: tabs show five, no loading cell or note |
| Handoff deviations | Pass | CRITIQUE-2.md: every open item (12–26) has a written reason |
| Motion | Pass | review-animations re-review: Approve (C10.6); reduced-motion walk clean (C10.6); BENCHMARKS "Motion review": no frame over 50 ms caused by animation, 0 ms forced layout during motion |
| Contrast | Pass | tests/config/tokens.test.ts: every PAIRS entry meets WCAG AA in light and dark (in `npm run verify`, 1483 tests) |
| Impeccable detector | Pass | `impeccable detect --json src/ui src/lab src/styles`: `[]` |
| Independent sign-off | **Fail** | second-opinion subagent, brief + docs/screenshots/: "Distinctive: yes, Finished: no" |

Sign-off defects, confirmed on the fresh 1024×640 shot where marked (✓):

1. ✓ Parameters at 1024: the table runs to the window edge past the readouts and tab rule
   (~999 px); EVIDENCE "Uncertain" sits flush with no gutter.
2. ✓ Endpoint title breaks inside a path segment at its hyphen ("/ctrl-" / "segment").
3. Overview: "k of n" counts ragged (about x 1170 and 1216 at 1280) because the level boxes
   differ in width.
4. Export dialog: one kind of opt-in drawn as a switch above a checkbox; the switch state is
   hard to read (CRITIQUE-2 #25 kept it, after S04a).
5. Sidebar EV column and summary line: inferred and observed read as typed "--" and "—"
   (CRITIQUE-2 #15, deferred).
6. "Responses 200 3" lacks the "×" the status readout uses.
7. ✓ 1/1 presence pie at 1024 reads as a sunburst.
8. ✓ Key strip status truncated at 1024 ("Opened: 6 en…").
9. Corner registration marks not visible at 1280 (CRITIQUE-2 #13, deferred).
10. ~50 px dead gap under "From 3 original paths"; the template's count sits above the box
    baseline.
11. Unconfirmed: sidebar CLASSES digits may carry a green tint in dark.

Also seen in the gate: the lab search field clips its placeholder ("Filter endpoin").

Next: C10.8 fixes 1–4, 6–8, 10, 11 and the tabs' loading cell; it decides 5 and 9 with an ADR
against the handoff; then G6 runs again.

MCP check at the close: C10 used context7 (Base UI 1.9.0, C10.1), playwright (C10.2-C10.7
interactions, reduced motion, measurements), chrome-devtools (traces, C10.2-C10.6), web-fetch
(C10.5 menu wording). Gaps run at the close: no C10 commit had a desktop check, and C10.8's UI
commits used the playwright-core harness instead of the playwright MCP.
- playwright (browser build, 1024x640): Ctrl O, Ctrl K, Tab to the list, Enter, Alt 2 reach
  Parameters by keyboard; the table exposes six named columns (no FIRST); every control is
  named; Export's two opt-ins are named checkboxes. Only console error: Vite's hot-reload
  socket on the non-default port 5199 (CSP connect-src; dev server only).
- webview-cdp (tauri:dev:cdp): Windows reduced motion on, so the demo showed only its still
  (as specified); import and open by script; EV mark 1x18 px upright, corner marks 2 px in,
  Overview counts end at x 1256; no console message; only ipc.localhost requests.
- windows-mcp: frame buttons and list options named in the UI Automation tree; window
  screenshot (app window only) in design/shots/desktop/c10-close-window.png.

Close self-review (design-review; a fresh code reviewer over `main...HEAD -- src`): no blocking
finding. Fixed: under reduced motion the title fade ran only on every second pick (the fade
never cleared its origin). For C11: an observed path segment that is literally `REDACTED-<n>`
or `[REDACTED]` is drawn hatched (`PathText`); the finish ends early on any status change;
`recon-title` is a fixed id (one Reconstruction at a time today).

### C10.8 gate G6 fixes

- [x] C10.8 sign-off defects from the first G6 run
  - C10.8a: Parameters and Headers drop the FIRST column below 1280 (M01; CRITIQUE-2 #18):
    the table measured 722 px in a 695 px column at 1024, now 695. The endpoint title breaks
    between "/segment" units, never at a hyphen inside one.
  - C10.8b (ADR-0037, second opinion: agree with changes): no pie when n = 1, only the count
    (1/2 to 1/5 checked at 1x: wedges still read as pies); the sidebar EV column draws an
    upright 18 px mark (a horizontal rule read as "--", "—" or n/a); corner marks 2 px inside
    the frame (on it, ink 2 only lightened the corner); the import box uses `Corners`; the Key's
    one-sample example and copy follow.
  - C10.8c: Overview counts in a column of their own (all at x 1216 at 1280); "Responses
    200 ×3" as the readout writes it; the template note no longer reserves a second row (the
    ~50 px gap) and centres on its chip; below 1280 the Key strip drops its Ctrl L hint (the
    status line fits: 182 px, whole); "Include observed values" is a checkbox like the option
    below it; lab: tabs list all six states, the search sample is not clipped. Not a defect: the
    sidebar's green CLASSES digits are the 2xx status colour (`--s2`), which the brief allows.

G6: PASS (2026-12-03), re-run after C10.8, checks on `5d56067`:

| Check | Result | Evidence |
|---|---|---|
| Line grammar | Pass | `lint:grammar` "grammar check OK" (the upright EV mark lives in grammar.css) |
| Tokens | Pass | search of src/ outside src/styles and src/motion: no colour literal (only colour-maths helpers in src/lab/color.ts), every radius a token, one duration (the platform download revoke delay, allowed with its reason); tokens.test.ts enforces it |
| States | Pass | `npm run shots` (138 files), lab-controls light and dark: every primitive shows default, hover, active, focus, disabled and loading, or says why it has none ("instant: no loading", tabs included) |
| Handoff deviations | Pass | CRITIQUE-2.md: every open row has a written reason; its G6 addendum lists what C10.8 changed; ADR-0037 records the three redrawn marks |
| Motion | Pass | review-animations re-review: Approve (C10.6); reduced-motion walk clean (C10.6); BENCHMARKS "Motion review": no frame over 50 ms caused by animation. C10.8 changed no motion |
| Contrast | Pass | tokens.test.ts AA pairs in both themes, in `npm run verify` (1491 tests) |
| Impeccable detector | Pass | `impeccable detect --json src/ui src/lab src/styles`: `[]` |
| Independent sign-off | Pass | fresh second-opinion, brief + docs/screenshots/: "Distinctive: yes, Finished: yes". Its one blocking item (Original paths find numbers past the column) was measured inside it (text and rule both end at x 1256 of 1280, 4x crop); shown the crop, it withdrew it |

Minor items from the sign-off, for the C11 polish backlog: the chain's ORIGIN box truncates
the host at 1280 ("paths.examp…"); evidence chips draw a short rule before the word, read as
typed dashes; two Overview "GET /users/{id}" rows from different origins look identical; the
dark Overview bars are the brightest mass on screen; withheld chips sit low on the serif title's
baseline. Kept: "REDACTED-1" (a numbered withheld path segment) beside "[REDACTED]" (a withheld
value) is the engine's placeholder scheme (ADR-0009); "1/1" without a pie is ADR-0037.

## C11 release

Time: planned 4.5 h (the C11 plan) / actual ≈ 4.3 h measured by timestamps (UTC+6): from the C10
merge at 03:14 to the close at ≈ 07:30 on 2026-12-03 (release ≈ 3.9 h, then C11.7b, C11.7c and the
close). Under plan.
Gate: G7
Cuts: the MSI installer (safe-to-cut 5), decided in the C11 plan: installing it needs a UAC
prompt the desktop check cannot approve, so it would ship untested; the NSIS per-user installer
ships instead (C11.6).

- [x] C11.1 accessibility
  - axe-core 4.14.1 (dev only) in `npm run e2e` as E2E-14: 36 states in both themes, a named
    control check and a Tab walk (441 stops, a solid ring at each, no trap). The first audit:
    41 axe findings in 5 rules. Fixed: Label in Name on list options, strata, reveal bars, tree
    items and Evidence rows (C11.1a); three `--ink-3` text colours below AA (C11.1b); the filter
    count as a status message (C11.1c). Kept as a WCAG exception: reveal bars inside a code line
    (2.5.8 inline). No keyboard defect found: every action was already reachable and ringed.
  - Not verified: Narrator speech (names and roles checked in the UI Automation tree instead).
- [x] C11.2 performance
  - `npm run bench` (Edge, production build), chrome-devtools traces and heap readings, and a
    desktop run of the release exe; every result in BENCHMARKS "C11.2". Every ARCHITECTURE budget
    is met (50 MB to first list 0.5 s; UI tasks ≤ 43.9 ms up to 150 MB; filter ≤ 40 ms at 2,000
    and 5,000 endpoints; a 500-sample endpoint opens in ≤ 88 ms; export of 500 endpoints 0.3 s;
    renderer peak 5.6× the file at 150 MB). No code change was needed.
  - Reliability: refusal above 500 MB in 25 ms naming the limit; one malformed entry among 3,000
    skipped with the rest kept; a second import shares nothing; the desktop window kept
    responding to real keys during a 150 MB import; policy patterns ≤ 2.35 ms on 1 MB strings.
  - Decided in C11.3 (ADR-0038): a forced out-of-memory (V8 heap capped at 128 MB) ends the
    whole renderer and leaves WebView2's error page; its Refresh restores an empty, working app;
    ADR-0001's shell reload is withdrawn. `supportedFileBytes` stays 100 MB (no budget missed; 8 GB machine
    unmeasured). The three extra property-test seeds (G1 carry-over) were added in C11.G.
- [x] C11.3 security review
  - THREAT_MODEL "Verification, v0.1.0": evidence for T1–T17 (7 verified, T10 verified for messages, 9 partly; what
    is unverified stated); src searches, CSP and capability allow-lists, debug build and `dist/`
    scan, chrome-devtools network list (own origin only, no CSP report), e2e, canary harness,
    npm audit, /security-review (no findings). Fixes: CI audit gate (`npm run audit`), licence
    list with every Rust crate, a T10 canary test across sessions, ADR-0038 (renderer
    out-of-memory), T14 row amended for ADR-0030.
- [x] C11.4 graph + docs audit
  - Every tracked file re-read: 99 stale or vague purposes rewritten; the builder now reads HTML
    entry pages and CSS (`@import`, `url()`), and edges into collapsed folders point at the folder
    (29 edges added, test `tests/tools/repoGraph.test.ts`); ~20 stale source comments fixed;
    ARCHITECTURE, DATA_MODEL (policy table equal to `policy.ts`), TEST_STRATEGY, G0_REVIEW and
    THREAT_MODEL T6 synced; every ADR has a status line; every amendment an Implemented line
    (21 yes, A3, A4, A7 partly). TEST_REPORT 9.4.6 corrected to PARTIAL.
  - Open, owner C11.G (product gaps found, not fixed here): search past the per-endpoint cap,
    the §5.3 export of original values, unsupported traffic in exports (A3), form fields as typed
    parameters (A4), no test for the `view.*` row caps. All settled in C11.G: fixed or decided
    (ADR-0042, ADR-0043); see the G7 verdict.
- [x] C11.5 README
  - README.md: demo and two screenshots, promise and line grammar, HAR capture in Chrome, Edge
    and Firefox (sanitized default since Chromium 130; Firefox keeps cookies), install with the
    SmartScreen note, build from source, exports and `x-archaeologist`, security model, known
    limitations, links. Fact-checked against the code (second opinion: 8 corrections, all taken).
  - For C11.6: confirm the Install section and the `tauri build` output path against the real
    installer (name, per-user install, SmartScreen screen) and update the README in that commit.
- [x] C11.6 installer
  - NSIS only, per user, WebView2 bootstrapper only if missing, unsigned (ADR-0039, second
    opinion: agree with changes); 2.77 MB after the ADR-0040 rebuild, SHA-256 in BENCHMARKS. Desktop check of the installed
    release: silent install, Start-menu launch, whole flow, connections, silent uninstall
    (TEST_REPORT DT-13 to DT-16). README Install and security model updated.
  - Fixed in C11.6 (ADR-0040, THREAT_MODEL T18): the shell creates the WebView2 environment with
    custom crash reporting on and deletes minidumps at start and at exit; verified on the release
    exe (TEST_REPORT DT-17 to DT-19). The empty screen's privacy line now uses the README's
    wording, "The app sends nothing anywhere.", since WebView2 keeps its own connections.
- [x] C11.6b pre-publication audit and repo visibility decision (after C11.3 and C11.5): audit
  the whole history, not only HEAD, for secrets, local paths and personal data in files and
  screenshots; known items from the C7 close audit: `design/shots/desktop/c7-4-overwrite-question.png`
  (commit `099549e`; Windows user path, OneDrive entry, Documents listing) and the personal email
  in 97 commits' author metadata. The owner decides whether to rewrite history (one rewrite for
  both, the only exception to "never rewrite pushed history") and whether to make the repo public.
  - Audit done 2026-12-03: `docs/PUBLICATION_AUDIT.md`. No secret in any of 213 commits. Open for
    the owner: P1 personal email in 202 commits' metadata, P2 the C7 Save-dialog screenshot (and
    three low-risk desktop shots), P3 nine vendored skills and their photos without licence
    texts (licence texts added 2026-12-03), P4 no project licence and the default Tauri icons. GitHub keeps the 11 PR refs, so a
    rewrite should go to a new repository.
  - Owner's decision (2026-12-03): accept the exposure (P1 email in commit metadata, P2
    screenshots), no history rewrite; the repository was made public the same day. `main` gains
    the LICENSE and the C11 work when the C11 branch merges.
  - App icon (P4) done 2026-12-03: `npm run icons` draws the section mark at every size (paper
    margin, lines 1 px up to 32 px, size/32 above) into `src-tauri/icons/`, `icon.ico` (16–256,
    with 20 and 40 for 125%) and `public/favicon.png`; the NSIS installer and uninstaller use it
    too (before: NSIS's default). Second opinion: agree with changes, all taken. Checked in the
    release exe, the installer and the running window's taskbar button.
  - Project licence done 2026-12-03 (ADR-0041): MIT, handle as holder, shipped in
    `public/licenses/`, MIT in package.json, Cargo.toml and the bundle (exe and installer
    properties carry the copyright), README Licence section; second opinion: agree with changes.
- [x] C11.G gate G7
- [x] C11.7 release
  - Project complete: API Archaeologist v0.1.0. Merged by `merge(C11): release v0.1.0`, the
    installer rebuilt from `main`, annotated tag `v0.1.0`, GitHub release with the NSIS installer.
- [x] C11.7b release docs: README Install points at the v0.1.0 release and its checksum;
  BENCHMARKS records the released installer (size, SHA-256, `uninstall.exe` re-measured).
- [x] C11.7c remove the five P2 desktop screenshots from `main` (owner's request); they stay in
  history and the `v0.1.0` tag, since history is not rewritten (PUBLICATION_AUDIT).

C11 close (2026-12-03): `main` green in CI at `e9f5b3c`; release v0.1.0 published with
`API.Archaeologist_0.1.0_x64-setup.exe` (2,751,660 bytes, SHA-256 equal to BENCHMARKS); the
annotated tag `v0.1.0` resolves to the merge commit `335d165`.

MCP used in C11: playwright (C11.1 keyboard path and snapshots), chrome-devtools (C11.2 traces,
heap, request lists; C11.3 CSP and network), webview-cdp and windows-mcp (release exe, installer,
out-of-memory recovery, crash dumps, icon, DT-12 to DT-22), context7 (Base UI 1.9.0, Tauri 2
prerequisites and NSIS options, WebView2 hooks), claude-code-docs not needed. Skipped then and run
at the close: the playwright check after the UI changes in `95ec56c`, `c5844c3`, `9573181` and
`71dabd9` (production build, synthetic capture: 60 originals, one GraphQL and one WebSocket
entry). Results: the empty screen reads "The app sends nothing anywhere."; the notice names 2
requests on 2 endpoints analysed only as plain HTTP; search for the 55th original path finds
`/items/{id}`; Export lists 1 endpoint and leaves out the 2 entries; no console message; requests
to the page's own origin only. One finding, not fixed: the notice says these endpoints "carry the
unsupported label in the list", but the rows and the endpoint view carry none; the label is the
Traffic filter's "unsupported" chip. Owner: the next release (copy or row label).
- [x] C11.8 unsupported notice wording: it now says the Traffic filter counts these endpoints as
  "unsupported" (the one place the class shows); SPEC_AMENDMENTS A3 corrected the same way. Ships
  with the next release; v0.1.0 keeps the old wording.
- [x] C11.9 owner's decision: keep the repository private. Set back to private on 2026-12-03 with
  `gh repo edit --visibility private` (0 forks, 0 stars, 0 watchers). The v0.1.0 release and its
  installer are now visible to collaborators only; history is not rewritten (PUBLICATION_AUDIT).
- [x] C11.10 cross-spawn audit exception renewed to 2026-12-31 as a fallback (ADR-0044).
- [ ] 2026-12-13, after 03:57 UTC: review the cross-spawn 7.1.2 diff, publisher and install
  scripts; `npm update cross-spawn` (no override, no eslint bump); the lockfile diff touches only
  cross-spawn; remove the `EXCEPTIONS` entry; `npm run audit` green. Do not chase a newer 7.1.x.

G7: PASS (2026-12-03), final acceptance, checks on `71dabd9` (CI green there) and the release
build made from it:

| Check | Result | Evidence |
|---|---|---|
| Gates G0 to G6 | PASS | G0, G1, G2, G3, G4, G5 recorded above; G6 FAIL then PASS on its re-run after C10.8 |
| Evidence integrity (traceability 100 %) | PASS | `tests/contract/traceability.test.ts`: every exported operation, status, parameter, header, body and schema node carries `x-archaeologist`, every find number names an entry that shows the claim, and exactly the expected operations are exported |
| Redaction boundary (0 canaries) | PASS | canary `views.test` and `exports.test` (every reply and file but the one revealed value); E2E-12 (3 downloads, no canary); DT-14 and DT-20 (files from the installed and release builds, no canary) |
| Network silence | PASS | release CSP `connect-src ipc: http://ipc.localhost` (`tauri-conf.test`); capability allow-list (`capabilities.test`); lint bans on fetch, XMLHttpRequest, WebSocket, EventSource and sendBeacon (src/ matches are strings only); chrome-devtools request list C11.3 (own origin only); installed build's connections C11.6 (DT-15: the page owns no socket); E2E-13; DT-20 offline |
| `npm run verify` | PASS | 7 of 7 steps; 1,569 tests in 106 files |
| `npm run e2e` | PASS | E2E-01 to E2E-14 |
| CI on the branch | PASS | GitHub Actions success on `71dabd9` |
| Benchmarks | PASS | every ARCHITECTURE budget met in C11.2; 400 and 499.5 MB imports with no UI-thread task of 50 ms or more (BENCHMARKS, C11.G); worker search over 150,000 originals: 522 ms once, then 0 to 2.5 ms (ADR-0043) |
| No paid API, account, cloud service, telemetry or LLM | PASS | runtime dependencies, each local: react and react-dom (UI), @base-ui/react (headless primitives, ADR-0028), @tanstack/react-virtual (virtualized lists), yaml (YAML export, ADR-0020), @tauri-apps/api (desktop bridge); Rust: tauri and tauri-plugin-dialog (shell, Save and Open dialogs), webview2-com and windows-core (WebView2 environment, ADR-0040). None calls a network service; `dependencies.test` holds the allow-list. WebView2's own connections to Microsoft are the runtime's, stated in the README (THREAT_MODEL T18) |
| README | PASS | what the app does, capturing a HAR, install, build from source (development), usage, exports, security model, known limitations, licence; read against SPEC §12 |
| TEST_REPORT | PASS | every SPEC §9 test and every §12 item with result, tester and where; "Remains unverified" lists 8 items with reasons |

Fixed in C11.G before the verdict (each its own commit): unsupported traffic left out of every
export and the omissions stated in `info.description` (A3, `c5844c3`); search reaches every
original path (ADR-0043, `9573181`); tests for the view caps and three more mutation seeds
(`5219f27`); `log.browser` and a capture holding every hostile kind (`5fb0344`).
Decided as known limitations, none touching an invariant or an earlier gate (ADR-0042,
`71dabd9`): no export option for original values (§5.3, so §9.4.6 is Not tested for that
option), the A4 extras, and unsupported endpoints analysed as plain HTTP, said so in the app.
Not met and stated: nothing in SPEC §12. Remains unverified: Windows 10, Narrator speech, 150 %
scaling, Alt+1..7 from the OS keyboard, reveal hiding when switching apps, the network adapter
switched off, the §5.3 option, and `SetWindowPos` below the minimum (TEST_REPORT).

## Project total

v0.1.0 complete on 2026-12-03. Budget 26 h (the project brief). Actual ≈ 28.6 h measured by
timestamps: C0 0.9, C1 0.5, C2 3.9, C3 2.3, C4 0.8, C5 1.5, C6 0.85, C7 1.45, CD1 0.25, C8 3.7,
C9 3.7, C10 4.4, C11 4.3 h. About 10% over the budget; the sum of the per-chunk plans is 28.25 h
(CD1's 1.5 h included). Not measured: spec drafting before C0, each chunk's kickoff before its
first commit, and the owner's waits. One cut over the whole project: the MSI installer (C11).

## Decisions

D1–D8 were renumbered by the C1.4 brief and decided in C1.4 (decision-record skill, second
opinion each). Amendment decisions are in `docs/SPEC_AMENDMENTS.md`.

| ID | Decision | Chosen | ADR |
|---|---|---|---|
| D1 | Where the engine runs | One pure-TS Web Worker per capture; a renderer out-of-memory shows WebView2's error page, Refresh restores an empty app | ADR-0001, ADR-0038 |
| D2 | How files get in and out | File API import; Rust `save_export` command, no fs plugin (changed) | ADR-0002 |
| D3 | Parsing strategy | `JSON.parse` behind `parseHar`; 500 MB refusal; measured supported size (changed) | ADR-0003 |
| D4 | Validation | Hand-written tolerant normalizer with one wrong-type rule table | ADR-0004 |
| D5 | Path normalization | SPEC N1–N3 plus N4 (ULID, 24+ hex) with sibling evidence (changed) | ADR-0005 |
| D6 | Schema inference | Counting summary; `oneOf` per F6, no type arrays; required needs 2 bodies (changed) | ADR-0006 |
| D7 | Redaction and export defaults | Boundary redaction; word-match names, all cookies; structure-only exports per origin (changed) | ADR-0007 |
| D8 | UI state and window chrome | Hand-written store, latest-request-wins; native frame unless C8.5 check passes (changed); the check passed, custom bar ships | ADR-0008, ADR-0030 |
| D20 | YAML library | `yaml` 2.9.1 at run time, YAML 1.1-compatible quoting | ADR-0020 |
| D21 | OpenAPI validator | `@seriousme/openapi-schema-validator` 2.12.0, tests only, own graph rule | ADR-0021 |

Earlier positions no longer numbered as decisions: Windows 10/11 x64 first and the private repo
are fixed by CLAUDE.md and C0; bundled fonts and assets follow from hard constraint 5; the UI
primitives decision gets its own ADR in C8; the YAML library for `openapi.yaml` is ADR-0020
(C7.2; SPEC §3: maintained, no network).

## Cuts

- C11: the MSI installer (safe-to-cut 5); the NSIS per-user installer ships instead (C11.6).
