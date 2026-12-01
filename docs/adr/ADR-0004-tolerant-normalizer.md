# ADR-0004 Hand-written tolerant normalizer

Status: accepted, 2026-12-01 (C1.4). Decision D4.

## Context
How is a parsed HAR validated and turned into `NormalizedEntry` records? Feature 1 requires
tolerance of missing optional fields, skipping with find number and reason, keeping entries with
no response, and specific invalid-HAR messages; untrusted-input rule 7 forbids capture values in
diagnostics. Facts: whether zod/valibot issue objects carry the received input (not checked);
whether ajv compiles validators with `new Function` (not checked; the reviewer recalled it does,
which would break constraint 3 and the CSP).

## Options
A. Hand-written normalizer with typed accessors returning value-free diagnostics; no library.
B. A runtime schema library (zod, valibot) per entry. C. A JSON Schema validator (ajv).
D. No up-front validation.

## Decision
A, unchanged from the starting position, with one rule table added.

## Because
Robustness and privacy: per-entry tolerance and value-free diagnostics are the requirement, and A
produces them directly. B adds a dependency whose issue objects would need auditing for leaked
input and mapping to codes anyway; C risks `new Function`; D scatters skip logic and breaks
§9.1's single report.

## What the second opinion argued and how you answered it
It agreed with changes: hand-written accessors drift unless one rule decides each edge case.
Adopted, as a table every accessor follows: a value of the wrong type counts as absent and is
never coerced (`method: 7` is `missing-method`, not "7"); a non-object entry is
`entry-not-object`; a status that is not an integer from 100 to 599 makes the response
status-unknown (0 stays "no response", Feature 1) and is not grouped on; header, query and
cookie names go into `Map`s; every URL or parse exception becomes a code and its message is
dropped. Tests: wrong-type fixtures per field and property-based tests with canary values.

## Consequences
- C3.3 writes the accessors and the rule table; DATA_MODEL diagnostics gain
  `status-out-of-range`.
- No runtime dependency is added.

## Revisit when
The set of HAR fields read grows enough that a declarative schema would be clearer, and a library
is shown not to put input values in its errors.
