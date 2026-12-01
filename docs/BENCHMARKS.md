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

## UI responsiveness during import

| File size | Longest main-thread task (ms) | Input delay (ms) | Frames dropped | How measured | Date | Commit |
|---|---|---|---|---|---|---|
| | | | | | | |

## Filter latency with 2,000 endpoints

| Action | Latency (ms) | How measured | Date | Commit |
|---|---|---|---|---|
| | | | | |

## Export time

| Export | Endpoints | Time (ms) | Output size (MB) | Date | Commit |
|---|---|---|---|---|---|
| | | | | | |

## Installer size

| Installer | Size (MB) | Version | Date | Commit |
|---|---|---|---|---|
| | | | | |
