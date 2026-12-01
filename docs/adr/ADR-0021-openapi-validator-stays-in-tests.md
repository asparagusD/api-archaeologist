# ADR-0021 The OpenAPI validator stays in tests

Status: accepted, 2026-12-02 (C7.2). Extends ADR-0018.

## Context
How should tests prove that exports are valid OpenAPI 3.1 (SPEC §9.5, §12) while Ajv-based code
stays out of `src/`? Facts (checked): `@seriousme/openapi-schema-validator` 2.12.0, published
2026-11-13, MIT; depends on ajv ^8.20.0 (deduped with the repo's 8.20.0), ajv-formats 3.0.1 (MIT),
ajv-draft-04 1.0.0 (MIT), yaml ^2.9.1; `index.js` imports `node:fs/promises`; `validate(obj)`
resolves `{ valid, errors }` (context7, seriousme/openapi-schema-validator). Its 3.1 schema checks
Schema Objects loosely (default dialect `.../oas/3.1/dialect/2024-11-10`). Ajv skips `__proto__`
under `properties` only (DEBUG_LOG C6.3); a probe showed a `/__proto__` path is still checked.

## Options
A. This validator as an exact-pinned dev dependency used from `tests/helpers/openapi.ts`, with a
   graph rule keeping it out of `src/**`, plus strict Ajv 2020 compiles of every Schema Object.
B. @readme/openapi-parser or @apidevtools/swagger-parser. C. Vendor the official 3.1 schema and
   dialect JSON into `tests/` and use the existing Ajv helper. D. Structural tests only.

## Decision
A, with a new rule `openapi-validator-tests-only` rather than widening `ajv-tests-only`.

## Because
Honest results need a real validator (D fails §12). A does the `$dynamicRef` and dialect wiring C
would hand-build; B adds `$ref` resolvers nothing needs and is Ajv underneath too.

## What the second opinion argued and how you answered it
It agreed with changes. Validate the serialized files, not the builder object: done (JSON.parse of
the JSON text, yaml.parse of the YAML text, each validated). Rename keys so `__proto__` and lone
surrogates are checked: the strict Schema Object compile already renames property names (C6.3b);
paths are pattern properties and are checked (pinned test). Use a rule of its own with an honest
name: adopted. Make the rule its own commit: adopted. Strongest alternative C stays the fallback
if this package's age, licence or dialect handling ever fails.

## Consequences
- `tools/repo_graph/rules.json` gains `openapi-validator-tests-only`.
- `tests/contract/openapiValid.test.ts` validates every fixture's documents in both formats.

## Revisit when
The app needs OpenAPI validation at run time, or the package stops being maintained.
