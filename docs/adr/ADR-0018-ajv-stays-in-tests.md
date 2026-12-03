# ADR-0018 Ajv stays in tests

Status: accepted, 2026-12-02 (C6.3c). Implemented: both graph rules are in force; the built bundle (`dist/`) was scanned in C11.4 and holds no `new Function` or `eval(`.

## Context
How should the JSON Schema validator stay out of shipped code? C6.3b added Ajv 8.20.0 as a dev
dependency for the schema soundness tests (`tests/helpers/jsonSchema.ts`). Ajv compiles
validators with `new Function`, which hard constraint 3 forbids in the app. Facts (checked, repo
graph): the scanner maps every `ajv/...` subpath to `pkg:ajv` and sees static, dynamic and
`require` imports (`tools/repo_graph/lib.mjs`); `src/` test files import `tests/fixtures` and
`tests/support`. The release CSP has `script-src 'self'` without `'unsafe-eval'`
(`tests/config/tauri-conf.test.ts`), so a stray `new Function` fails in the desktop webview, not in
the browser build.

## Options
A. A graph rule `ajv-tests-only`: `src/**` (tests included) may not import `pkg:ajv` or `pkg:ajv-*`.
B. Nothing: Ajv is a dev dependency and the config grep finds `new Function` in `src/` only.
C. Forbid every dev dependency in non-test `src/`. D. A config test that Ajv is only a dev dependency.
E. A scan of the built bundle for `new Function` and `eval`.

## Decision
A, plus a second rule `src-code-never-imports-tests`: non-test `src/` files import nothing from
`tests/`. E is recorded for C11.

## Because
Honest and secure at the cost of two rule entries: `graph:check` runs in `verify` and CI and names
the file. B relies on intent; C needs exceptions for every test runner; D proves nothing about
imports. Probes: a plugin import and an Ajv import from a `src/` test both failed, as did the helper
imported from shipped code.

## What the second opinion argued and how you answered it
It agreed with changes. A alone misses Ajv reached through the test helper and Ajv plugins:
`pkg:ajv-*` and the `tests/**` rule were added (src tests keep their fixtures by an `except`). It
named E as the check of the property itself (any package, any route); it needs a build, so it
belongs with the release config tests (G7). A regex scanner misses computed `import(name)`, which
needs deliberate evasion; accepted.

## Consequences
- `tools/repo_graph/rules.json` gains both rules; any rule change still needs an ADR.
- C11: scan `dist/` for `new Function`/`eval` after `vite build`, with a reviewed allow-list.

## Revisit when
A runtime dependency is added, or the app needs schema validation at run time (C7 export checks).
