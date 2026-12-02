# Benchmarks

Measured on the release build unless a row says otherwise. Every row records the date, the
commit, the machine and the synthetic fixture used. Times in milliseconds, sizes in MB.

## Machines

| Id | Machine |
|---|---|
| M1 | AMD Ryzen 5 5600X (6 cores / 12 threads), 31.9 GB RAM, Windows 11 Pro 10.0.26200, WebView2 158.0.4370.45 |

## Import time by file size

C2.5b parse-memory spike (read + `JSON.parse` + count only; C3 adds the real pipeline, so its
"Analyze" column stays empty until then). Release build, median of three runs, time from setting
the file input to the final status line. Fixture: `large-synthetic`, seed 1, with non-ASCII text.

| File size | Read | Parse | Analyze | Total | Date | Commit | Machine | Fixture |
|---|---|---|---|---|---|---|---|---|
| 10 MB | — | — | — | 244 (64–261) | 2026-12-01 | app d19a8b8 | M1 | large-synthetic s1 |
| 50 MB | — | — | — | 497 (175–574) | 2026-12-01 | app d19a8b8 | M1 | large-synthetic s1 |
| 100 MB | — | — | — | 925 (367–1,252) | 2026-12-01 | app d19a8b8 | M1 | large-synthetic s1 |
| 200 MB | — | — | — | 1,713 (781–1,716) | 2026-12-01 | app d19a8b8 | M1 | large-synthetic s1 |
| 400 MB | — | — | — | 3,338 (1,547–3,392) | 2026-12-01 | app d19a8b8 | M1 | large-synthetic s1 |
| 499.5 MB | — | — | — | 1,868 (1,863–4,181) | 2026-12-01 | app d19a8b8 | M1 | large-synthetic s1 |

C3.G (gate G1): the full ingest pipeline (read, depth pre-scan + parse, normalize every entry
into the EvidenceStore, summary). Release build, median of three runs (range in brackets), time
from setting the file input to the "Opened: …" status. Phase times are when the app's own phase
line first appeared, polled every 50 ms over CDP (S2), so they are accurate to about ±50 ms;
"Analyze" here is the normalize phase. At 10 MB the phases finish faster than the poll, so they
are not split (a dash). Fixture: `large-synthetic`, seed 1, non-ASCII text.

| File size | Read | Parse | Analyze | Total | Date | Commit | Machine | Fixture |
|---|---|---|---|---|---|---|---|---|
| 10 MB (1,467 entries) | — | — | — | 133 (111–322) | 2026-12-01 | app 4b1d035 | M1 | large-synthetic s1 |
| 50 MB (7,257 entries) | 118 (117–410) | 278 (236–304) | 119 (52–123) | 518 (473–766) | 2026-12-01 | app 4b1d035 | M1 | large-synthetic s1 |

Read and parse are not split: the worker posts no timestamps yet. The first run of each size was
fastest in both series, likely because the file was still in the OS cache from generation.

## Peak memory

C2.5b spike. "Renderer +MB" is the peak private bytes of the app's WebView2 renderer process
during the import minus its idle baseline (24–28 MB); the worker runs in that process. "App
tree" is the peak private bytes of the app and all its WebView2 processes. Median of three runs.

| File size | Text | Renderer +MB (× file) | Renderer peak, max of 3 | App tree peak | How measured | Date | Commit | Machine |
|---|---|---|---|---|---|---|---|---|
| 10 MB | ASCII | 32 (3.2×) | 56 | 216 | S1 | 2026-12-01 | app d19a8b8 | M1 |
| 50 MB | ASCII | 121 (2.4×) | 145 | 305 | S1 | 2026-12-01 | app d19a8b8 | M1 |
| 100 MB | ASCII | 258 (2.6×) | 281 | 441 | S1 | 2026-12-01 | app d19a8b8 | M1 |
| 200 MB | ASCII | 428 (2.1×) | 455 | 614 | S1 | 2026-12-01 | app d19a8b8 | M1 |
| 400 MB | ASCII | 806 (2.0×) | 832 | 991 | S1 | 2026-12-01 | app d19a8b8 | M1 |
| 499.5 MB | ASCII | 1,009 (2.0×) | 1,033 | 1,192 | S1 | 2026-12-01 | app d19a8b8 | M1 |
| 10 MB | non-ASCII | 44 (4.4×) | 70 | 229 | S1 | 2026-12-01 | app d19a8b8 | M1 |
| 50 MB | non-ASCII | 172 (3.4×) | 198 | 355 | S1 | 2026-12-01 | app d19a8b8 | M1 |
| 100 MB | non-ASCII | 405 (4.1×) | 430 | 589 | S1 | 2026-12-01 | app d19a8b8 | M1 |
| 200 MB | non-ASCII | 809 (4.0×) | 1,224 | 992 | S1 | 2026-12-01 | app d19a8b8 | M1 |
| 400 MB | non-ASCII | 2,395 (6.0×) | 2,419 | 2,577 | S1 | 2026-12-01 | app d19a8b8 | M1 |
| 499.5 MB | non-ASCII | 2,990 (6.0×) | 3,016 | 3,174 | S1 | 2026-12-01 | app d19a8b8 | M1 |
| 500.0 MB | non-ASCII | refused unread (4–7) | 31 | 190 | S1 | 2026-12-01 | app d19a8b8 | M1 |
| 10 MB | non-ASCII, full ingest (C3.G) | 63 (6.3×) | 87 | 224 | S2 | 2026-12-01 | app 4b1d035 | M1 |
| 50 MB | non-ASCII, full ingest (C3.G) | 207 (4.1×) | 234 | 367 | S2 | 2026-12-01 | app 4b1d035 | M1 |

S2 (C3.G): S1 with the harness updated for the C3.5 screen: it waits for the final "Opened: …" or
"This file could not be opened." line and records when each phase line first appears. The
renderer peak includes the worker's whole ingest (parsed tree, normalized entries, store); the
per-file ratio is higher than C2.5b's parse-only rows (10 MB: 6.3× against 4.4×; 50 MB: 4.1×
against 3.4×), within ARCHITECTURE's 6× budget at 50 MB and 0.3× over it at 10 MB, where the
fixed costs of the worker and React weigh most. The worker's own heap was not measured
separately (a busy worker does not answer DevTools heap queries).

S1: `node tools/bench/parseMemory.ts --exe src-tauri/target/release/api-archaeologist.exe <file>`
(release build, WebView2 debug port for that run only, file set through the input over CDP,
private bytes sampled from the OS every 100 ms, so a peak shorter than 100 ms can be missed).
Files from `npm run fixtures:large -- <MB> 1`; the ASCII series predates non-ASCII words in the
generator. The 500.0 MB file is 500,002,498 bytes, above `fileRefuseBytes`.

### Spike findings (C2.5b, ADR-0003, G0 P3)

- Every size up to 499.5 MB imported in all three runs on M1, in both text series; the app
  stayed usable and the 500 MB file was refused before reading.
- Non-ASCII text decides the cost: one non-ASCII character makes V8 hold the whole file as a
  two-byte string, so the realistic worst case is about 6× the file size at 400–500 MB, against
  about 2× for pure ASCII. ARCHITECTURE's "worker peak ≤ 6× file size" budget is met only just,
  and for read + parse + count alone; C3's model will add to it.
- At the limit the renderer needs about 3 GB. M1 has 32 GB, so this spike does not show whether
  an 8 GB machine reaches 500 MB (ADR-0003's revisit condition); C3 must measure that on a
  constrained configuration before `supportedFileBytes` is set.
- Consequences for C3: release the file text before normalizing (ADR-0003 already requires it)
  and measure again; keep the 100 MB `supportedFileBytes` default until then; the streaming
  fallback (ADR-0003 option D) stays the plan if the full pipeline exceeds the budget.

## Schema summary and merge

C6.G (gate G4): engine functions in plain Node (v24.14.0), not the release build; median of five
runs (range in brackets). 10,000 synthetic medium samples (seeded generator, average 769
characters, 7.7 MB in all: 5 scalars, up to 20 optional fields of mixed type, a nested object
with a nullable field, a string array of 0 to 7 items, an array of 1 to 10 objects).

| Step | Time (ms) | Date | Commit | Machine |
|---|---|---|---|---|
| `JSON.parse` of all 10,000 (for scale) | 41 (41–42) | 2026-12-02 | 184f72a | M1 |
| `summarize` each | 264 (256–306) | 2026-12-02 | 184f72a | M1 |
| `merge`, one at a time (left fold) | 12,370 (12,200–12,429) | 2026-12-02 | 184f72a | M1 |
| `merge`, balanced pairs (same summary, checked) | 190 (188–305) | 2026-12-02 | 184f72a | M1 |
| `emitSchema` of the result | 37 (37–37) | 2026-12-02 | 184f72a | M1 |
| App path: one group at `schema.maxSamples` (100), left fold | 1.7 (1.6–2.9) | 2026-12-02 | 184f72a | M1 |

The left fold is quadratic in samples: every merge copies each node's sorted find-number list,
which grows to 10,000. The app never folds more than `schema.maxSamples` (100) per group
(ADR-0019), so its cost is the last row. Any future caller merging thousands of summaries must
fold in balanced pairs (merge is associative, C6.2 properties): owner C11.2.

## UI responsiveness during import

| File size | Longest main-thread task (ms) | Input delay (ms) | Frames dropped | How measured | Date | Commit |
|---|---|---|---|---|---|---|
| 50 MB (7,257 entries) | 13 (none over 50; worker thread's longest 451) | not measured | not measured | T1 | 2026-12-01 | app 4b1d035 |

T1 (C3.G): production browser build (`vite preview`, release CSP) in the chrome-devtools MCP
browser (headless Chrome, no CPU throttling), M1. Trace started without a reload, file set
through the input, stopped at the "Opened: …" status; 594 ms recorded. Task lengths are the
top-level `RunTask` events per thread from the raw trace: 424 tasks on CrRendererMain, longest
13 ms; the parse and normalize run as one 451 ms task on the DedicatedWorker thread, off the UI
thread as ADR-0001 intends. No requests other than the page's own `favicon.ico` (404).

## Filter latency with 2,000 endpoints

Target (ARCHITECTURE): keystroke to updated list ≤ 50 ms. Fixture: 2,000 endpoints made in the
page (letters-only path words over 5 origins and 4 methods, 2 requests each, 4,000 entries); the
list draws about 66 rows of the 2,000. Typing "h3 post bc" then "api bcd list" into the search.

| Action | Latency (ms) | How measured | Date | Commit |
|---|---|---|---|---|
| Keystroke to next paint, production build, each of 10 keys | 16-24 (handlers 2-11) | Event Timing API in Chrome (chrome-devtools MCP), `vite build` + `vite preview` | 2026-12-02 | app C9.3b (on 80f91e2) |
| Worst keystroke (INP), production build | 35 | chrome-devtools performance trace (trace file not kept) | 2026-12-02 | app C9.3b (on 80f91e2) |
| Worst keystroke (INP), development build | 208 (handlers 198) | same trace in `npm run dev`; React development mode, not shipped | 2026-12-02 | app C9.3b (on 80f91e2) |
| filterAndSort only, 2,000 rows with 20 original paths each, median of 30 | < 50 asserted | `src/state/selectors.test.ts` (jsdom, Vitest) | 2026-12-02 | app C9.3b (on 80f91e2) |

## Motion during import (C10)

Fixture: 2,000 endpoints made by a scratch script with the fixture builder (5 origins, 4 methods,
2 requests each, 4,000 entries, 4.3 MB; `.cache/`, not committed). Production build (`vite build`
+ `vite preview`), chrome-devtools MCP trace from the file choice to 1.5 s after the Explorer.

| Animation | Longest main-thread task (ms) | Tasks over 50 ms | Composite failures | Dropped frames | Date | Commit |
|---|---|---|---|---|---|---|
| Excavation: strata lifts, fill, finish cover, row settle (motion on: all six kinds seen) | 29.1 | 0 | 0 of 9 animations | 0 | 2026-12-03 | C10.3 (on 88aef2d) |
| Reconstruction: three first openings in the Overview, 2,000 endpoints with `{id}` (6,000 entries) | 17.1 | 0 | 0 of 25 animations | 0 | 2026-12-03 | C10.3 |

| Controls (C10.4a): four method-toggle clicks re-filtering 2,000 rows | 14.1 | 0 | no animation recorded: a CDP click presses and releases in one frame, so the 140 ms press has nothing to run (the press was measured in playwright instead) | 0 | 2026-12-03 | C10.4a |

| Selection travel and tabs (C10.4b): five list-row clicks, 2,000 endpoints | 13.6 | 0 | 0 of 3 recorded (the trace under-counts: a page observer saw one travelling copy per click) | 0 | 2026-12-03 | C10.4b |

| Overlays (C10.4c): Key popover open and close, Export dialog open, a checkbox and a switch in it, Cancel; 2,000 endpoints | 20.0 | 0 | 0 of 4 recorded; a page observer saw opacity and transform transitions only (popover, scrim, dialog, check box, check mark, switch track, thumb) | 0 | 2026-12-03 | C10.4c |

| Feedback (C10.4d): method toggle twice and a pointer sort by path, 2,000 endpoints | 14.3 | 0 | 0 of 1; the path sort replaces every drawn row, so none slides (11 rows and headers slid in the spec-examples check) | 0 | 2026-12-03 | C10.4d |

Erratum (C10.2 row, replaced above): the chrome-devtools browser reports
`prefers-reduced-motion: reduce` unless emulated, so the C10.2 trace (42.6 ms, 6 animations)
recorded the reduced crossfades, not the lifts. Every motion trace now emulates
`no-preference` first, and lists the animation kinds seen during the trace.

## Motion review (C10.6)

Production build (`vite build` + `vite preview`), Chromium through the chrome-devtools MCP,
`prefers-reduced-motion: no-preference` emulated, 1280x800, CPU 1x. Fixture
`.cache/fixtures/c10-2000-templates.har` (2,000 endpoints with `{id}`, 5.7 MB, not committed).
Long frames come from a `long-animation-frame` observer in the page (every frame of 50 ms or
more, with its scripts and their forced style and layout); traces are in
`.cache/traces/c10.6-*.json.gz`.

| Scenario | Frames over 50 ms | Worst frame | Forced style and layout | Animations seen | Date | Commit |
|---|---|---|---|---|---|---|
| Import of 2,000 endpoints, file choice to 1.5 s after the Explorer (3 runs) | 1 in the first run, 0 in the next two | 67 ms, `Worker.onmessage` (the results commit), first run only | 9 ms in that frame; 0 elsewhere | demo (until it unmounts), phase covers, progress fill, finish cover, row settle | 2026-12-03 | C10.6 (on 6d02377) |
| Scroll the list top to bottom, 120 px per frame (497 frames, 6.6 s) | 0 | 15 ms | 0 | none (scrolling never animates) | 2026-12-03 | C10.6 |
| Open ten endpoints by pointer, 900 ms apart (travel, reconstruction) | 0 | no frame of 50 ms or more | 0 | travel copy, title, reconstruction lines, segments, names, frame, note | 2026-12-03 | C10.6 |
| Export dialog: open and Cancel, three times | 0 | 27 ms | 0 | scrim, dialog (opacity, transform) | 2026-12-03 | C10.6 |

No frame over 50 ms is caused by animation: the one long frame is the import's results
commit (React drawing the Explorer) before any Explorer motion starts, and it did not recur.
No layout thrash: forced style and layout is 0 ms in every frame where motion runs.

## Export time

| Export | Endpoints | Time (ms) | Output size (MB) | Date | Commit |
|---|---|---|---|---|---|
| | | | | | |

## Installer size

| Installer | Size (MB) | Version | Date | Commit |
|---|---|---|---|---|
| | | | | |
