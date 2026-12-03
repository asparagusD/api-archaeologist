# Gate G0: system design review

Date 2026-12-01, chunk C1. Verdict: **PASS**, after the changes listed below, all applied in the
same commit as this file.

## Pre-mortem

v0.1.0 shipped and failed. The seven most likely reasons:

| # | Failure | Area | Prevented by (before G0) | Detected by | Change made at G0 |
|---|---|---|---|---|---|
| P1 | Endpoints wrongly merged or split on real captures, so the export misdescribes the API | Correctness | N1–N4 conservative rules, originals kept, inferred labels (ADR-0005) | G2 goldens | New `realistic-shapes` fixture and a G2 condition to review its grouping goldens for over- and under-merging (TEST_STRATEGY) |
| P2 | A secret leaks through a URL path, userinfo or `Referer`/`Location` | Privacy | Name and value rules on query, headers, bodies, cookies (ADR-0007) | Canary suite, but it had no canary in those places | ADR-0009, amendment A20, threat T16, new canaries and a slug fixture |
| P3 | Real 100–300 MB captures crash the window or freeze the UI | Performance | Worker, measured supported size, streaming fallback (ADR-0001, ADR-0003) | G1 benchmark, too late to change the parser cheaply | Parse-memory spike moved to C2.4 (PROGRESS); view payloads paged and capped (`view.*` policy, `originals` and `search` requests) |
| P4 | The explorer is buried in noise (assets, browser headers), so users give up | Usability | Traffic classes hide assets and preflights (A3) | e2e and screenshot review | Amendment A21: browser-managed headers labelled and collapsed, still reported |
| P5 | A guess reads as fact: "required", "accepts", or a type labelled observed | Trust | Evidence levels, UI copy rule (evidence-integrity rule 8) | Nothing automatic | Copy lint in the configuration tests; parameter type and presence are separate claims; A22 for headers OpenAPI ignores |
| P6 | Desktop-only behaviour (drop handling, `save_export`, CSP with IPC) breaks and is found only at release | Platform | Desktop check in the mcp-usage skill | G7 only | Desktop checks added to G1 (import by picker and drop) and G5 (`save_export` dialog and write) |
| P7 | C9 and C10 overrun and the release slips | Schedule | Safe-to-cut list and the 50% rule (CLAUDE.md) | PROGRESS times, if filled in | Every gate now requires the chunk's actual time (and any cut) recorded in PROGRESS |

## Independent review

The second-opinion subagent read ARCHITECTURE, DATA_MODEL, THREAT_MODEL and ADR-0001–0008 and
named three weak points; verdict "agree with changes". All three are fixed:

1. **Secrets in URL paths and userinfo were never redacted** (constraint 4). Fixed by ADR-0009
   (itself reviewed, five changes adopted), A20, `safeUrl`/`safePath`, T16, fixtures.
2. **Parameter claims mixed inferred and observed**: the worked example exported an inferred type
   as `classification: observed`, and widening was undefined. Fixed: `type` (inferred) and
   `presence` (observed count) are separate claims everywhere; widening a mix to `string` is a
   conflict (Uncertain); `Accept`, `Content-Type`, `Authorization` go to
   `x-archaeologist.observedHeaders` (A22; OpenAPI ignores them as parameters, checked).
3. **View payloads grew with the capture** (150,000 originals in one message). Fixed: `searchText`
   capped with worker search beyond it, originals and find numbers paged (`view.*` policy rows,
   `originals`/`search` requests).

## Consistency check

Files compared: ARCHITECTURE, DATA_MODEL, THREAT_MODEL, TEST_STRATEGY, ADR-0001–0009,
SPEC_AMENDMENTS, `tools/repo_graph/rules.json`, CLAUDE.md. Mismatches found and fixed:

| # | Mismatch | Fix |
|---|---|---|
| 1 | Policy row `normalize.n4Hex` vs ADR-0005's `n4HexMinLength` | Rows `n4HexMinLength` 24 and `n4HexMaxLength` 128 |
| 2 | Name terms stored as `access_token` could never equal two joined words | Terms stored normalized (`accesstoken`), rule stated in the row |
| 3 | Term `csrf` in the policy, not in ADR-0007 | Removed (`x-csrf-token` already matches `token`) |
| 4 | Worked example cited `redact.paramNames` | Now `redact.nameTerms` |
| 5 | Worked example exported `Accept` as a parameter labelled observed | `observedHeaders` with separate claims (review point 2) |
| 6 | ADR-0003 says `fileWarnBytes`, DATA_MODEL `supportedFileBytes` | Row states they are the same threshold |
| 7 | ARCHITECTURE summary omitted the opt-in originals export | Added |
| 8 | CLAUDE.md constraint 4 allowed no exception, SPEC §5.3 requires two | Constraint 4 names reveal (A13) and opt-in originals |
| 9 | TEST_STRATEGY used `npm run bench` and `golden:update`, not in CLAUDE.md | Added to the command table |
| 10 | THREAT_MODEL T4 said out-of-memory only ends the worker | Matches ADR-0001 (renderer reload) and ADR-0003 (warning) |
| 11 | A custom title bar would import `@tauri-apps/*` outside `src/platform/tauri.ts` (rules.json) | Window controls go through the platform port (ARCHITECTURE) |
| 12 | A contract test could construct a `Worker` outside `src/worker/client.ts` (rules.json) | Contract tests drive the worker through the client |
| 13 | TEST_STRATEGY did not mention G0 | Gate section names it |

`tools/repo_graph/rules.json` needed no change: its four rules match ARCHITECTURE's layer rules.

## Later status (C11.4)

Not built in v0.1.0, although recorded above as changes made: the `originals` and `search`
requests (rows carry `searchTruncated`; the detail holds the first 500 originals; entries are
paged by `strata`), the `realistic-shapes` fixture and its goldens, the copy lint in the
configuration tests (it runs on exports only), and contract tests through the client (they drive
`src/worker/handler.ts`). `rules.json` now has nine rules. ARCHITECTURE, DATA_MODEL and
TEST_STRATEGY describe the built state.
