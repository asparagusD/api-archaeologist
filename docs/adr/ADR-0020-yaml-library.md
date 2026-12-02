# ADR-0020 The YAML library

Status: accepted, 2026-12-02 (C7.2). Decision named in PROGRESS and THREAT_MODEL T7.

## Context
How should `openapi.yaml` be written, in the worker and in the Node CLI? SPEC §3 asks for "a
maintained YAML library"; §5.4 and §9.5 ask that captured strings cannot change the structure and
that JSON and YAML describe the same document. Facts (checked): `yaml` 2.9.1, published
2026-09-11, ISC, no dependencies; exports `default` ./browser (no `process`, no `eval` or
`new Function`, pinned by a config test) and `node` ./dist; options aliasDuplicateObjects,
lineWidth 0 (no folding), compat, logLevel (context7, eemeli/yaml v2.9.1). `js-yaml` 5.5.0,
published 2026-10-15, MIT, depends on argparse. Probes: with `compat: "yaml-1.1"` the output
quotes `yes`, `no`, `on`, `<<`; lone surrogates are written as `\ud800` escapes.

## Options
A. `yaml` 2.9.1 at runtime: YAML 1.2, no aliases, no folding, `compat: "yaml-1.1"`, silent log.
B. `js-yaml` 5.5.0. C. Write the JSON text as the .yaml file (JSON is YAML 1.2).
D. A hand-written emitter that double-quotes every string.

## Decision
A.

## Because
Honest and robust first: parse-back tests show every hostile key and value (YAML and JSON
syntax, 1.1 and 1.2 scalars, lone surrogates, 1.2 MB strings) equal to the JSON under both a 1.2
and a 1.1 reader. C and D break §3 or put an escaper in our hands; B adds a dependency for no gain.

## What the second opinion argued and how you answered it
It agreed with changes. Plain scalars break YAML 1.1 readers (`on`, `<<`): answered by
`compat: "yaml-1.1"` instead of double-quoting everything, with a 1.1 parse test. Lone surrogates:
escaped by the library, tested through UTF-8 bytes. U+2028/U+2029 are line breaks in 1.1:
`visible()` now escapes them in every captured string. Library warnings could carry values:
`logLevel: "silent"` and a fixed `EncodeError`. The shipped browser build differs from the one
tests load: a config test scans it for `eval`/`new Function` until C11 scans `dist/`. A timing
threshold for long strings was declined (flaky); the 1.2 MB case runs in every test run.

## Consequences
- Runtime dependency `yaml` (exact pin, licence in `tests/config/dependencies.test.ts`).
- THREAT_MODEL T7 names this ADR. C7.4 encodes bundles with `serialize.ts` only.

## Revisit when
`yaml` 3 is released as stable, or a reader reports a file that parses differently in their tool.
