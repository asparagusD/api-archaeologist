# ADR-0001 Engine in a Web Worker

Status: accepted, 2026-12-01 (C1.4). Decision D1. Amended by ADR-0038 (2026-12-03): an
out-of-memory that ends the renderer shows WebView2's own error page, whose Refresh restores an
empty app; the shell reload below was never built and is withdrawn.

## Context
Where should the HAR analysis engine run? SPEC §3.1 requires TypeScript analysis, not Rust;
§5.4 and §6.5 require a responsive UI; I2 keeps raw values away from the UI.
Facts: `postMessage` copies by structured clone and `File` is structured-cloneable (checked,
context7 MDN); Vite emits `new Worker(new URL(...), {type:'module'})` as its own chunk with
literal options (checked, context7 Vite docs); V8's maximum string length is 2^29-24 code units
(checked, context7 MDN); whether a worker out-of-memory kills the whole WebView2 renderer (not
checked: no source found; measured in C3).

## Options
A. One module Web Worker per capture, pure-TS engine, terminated on the next import.
B. The UI thread, chunked with yields. C. Rust over IPC. D. A pool of workers.

## Decision
A, unchanged from the starting position, plus three additions from the review.

## Because
Honest results and privacy first: raw values live in one isolate that the UI cannot read, and
terminating it is the only reliable way to discard a capture (§5.1). B breaks §6.5 for large
files and puts raw values on the UI thread; C breaks §3.1; D gains nothing because `JSON.parse`
is one indivisible call, and it spreads raw values across heaps.

## What the second opinion argued and how you answered it
It agreed with changes. An out-of-memory error may crash the whole renderer, not only the worker,
so "the UI offers a new import" is unproven. Answer: the UI handles worker `error` and silent
termination; C3 tests a forced out-of-memory and, if the window dies, the shell reloads it with a
value-free message (shell support to be checked in C2/C3). Back-to-back imports could hold two
heaps: the client creates the next worker only after `terminate()` returns and drops every
reference. The file text is released before normalization, so text and tree never both peak.

## Consequences
`src/worker/client.ts` stays the only Worker constructor (C2.4); C3 adds the forced out-of-memory
test; large-file support depends on ADR-0003 and the measured `supportedFileBytes` (A17).

## Revisit when
C3 shows a renderer crash cannot be recovered, or the benchmark needs a streaming parser (D3).
