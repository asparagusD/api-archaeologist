# ADR-0003 Parsing strategy

Status: accepted, 2026-12-01 (C1.4). Decision D3. Amended by ADR-0038 (2026-12-03): above
`supportedFileBytes` the file is read and the warning comes with the result; no step asks to
continue before reading (the empty screen says so before every import).

## Context
How is the HAR file parsed? §5.4 rejects files over 500 MB and bodies deeper than 64 levels;
§9.1 wants line and column for syntax errors; §9.6 wants a file near the limit to import without
freezing. Facts: V8's maximum string length is 2^29-24 code units, about 537 million (checked,
context7 MDN); `Blob.text()` decodes the whole file, `Blob.stream()`/`slice()` give parts
(checked, context7 MDN); peak memory of `JSON.parse` on large HARs (not checked: measured in C3
and C11.2); whether V8 `SyntaxError` messages quote source text (not checked; treated as yes).

## Options
A. Starting position: worker reads with `Blob.text()`, depth pre-scan, `JSON.parse`; warn at
   100 MB, refuse above 400 MB; behind `parseHar(file)`.
B. A, keeping SPEC's 500 MB refusal and a measured supported size (A17).
C. A third-party streaming JSON parser. D. A hand-written string-aware tokenizer that finds each
   entry's span and parses entries one at a time.

## Decision
B. Changed from the starting position: the 400 MB refusal is dropped.

## Because
Never claim what was not run (constraint 8): 400 MB was a guess and contradicted A17 and the
policy table, while 500 MB is the SPEC. The guarantee comes from measurement: above the measured
`supportedFileBytes` the import warns that it may run out of memory and asks to continue; above
500 MB it refuses. C adds an unvetted dependency; D is kept as the fallback.

## What the second opinion argued and how you answered it
It agreed with changes. A depth pre-scan that counts brackets inside JSON strings would refuse a
normal HAR whose bodies contain `[[[`: the pre-scan is string- and escape-aware, with a fixture.
Engine error messages may quote captured text: line and column come from our own scanner's byte
position, never from the message. A silent worker death would spin forever: handled per ADR-0001.
If the C3 benchmark cannot reach 500 MB on an 8 GB machine, D becomes the default parser.

## Consequences
- `parseHar(file): { root, diagnostics }` is the only entry point; D can replace it. C3.2.
- Policy: `fileRefuseBytes` 500 MB, `supportedFileBytes` measured, `fileWarnBytes` = supported.
- A17 is accepted as changed; ARCHITECTURE pipeline rows and DATA_MODEL policy rows follow.

## Implementation note (C3.2)
`parseHar(file)` is `readCapture(text, byteLength)` in `src/engine/har/readCapture.ts`: the
engine stays pure, so the worker reads the `File` and passes its text and size. It returns a
`RawEntrySource` (count, entry at a position) that option D can implement instead.

## Revisit when
The C3 or C11.2 benchmark fails at 500 MB, or a maintained streaming parser passes review.
