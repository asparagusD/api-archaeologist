# ADR-0006 Schema inference

Status: accepted, 2026-12-01 (C1.4). Decision D6. Sampling superseded by ADR-0019 (C6.4): stratified find-number windows replace "the first 100 bodies by find number".

## Context
How are JSON schemas inferred? Feature 6 sets twelve rules and limits; rule 11 says mixed types
use `oneOf` listing each type (integer + number gives `number`), Feature 8 exports `oneOf` as is,
and §9.3 tests it. Facts (checked, context7 OpenAPI spec): Schema Objects are JSON Schema 2020-12;
`type` may be an array such as `[number, "null"]`; integers are defined mathematically, so `1.0`
is an integer.

## Options
A. Starting position: an order-independent counting summary, then emit; `required` needs 2
   samples; type arrays for primitive unions, `oneOf` only between non-overlapping shapes.
B. Feature 6 literally (`required` from one sample). C. Pairwise schema merge as samples arrive.
D. Keep all samples, infer lazily.
E. A's counting summary with Feature 6's emission: `oneOf` with one single-type branch per kind.

## Decision
E. Changed from the starting position: no type arrays.

## Because
Honest results and simplicity: `oneOf` branches of distinct JSON types cannot overlap, the one
real overlap already has the SPEC's `number` rule, so type arrays fix nothing and would need
amending F6, F8 and §9.3. The counting summary makes output independent of sample order (C is not)
and keeps no values, so a secret's type is usable without its content (§5.2; D is not).

## What the second opinion argued and how you answered it
It agreed with changes. Type arrays would encode "nullable" two ways: dropped, so nullable is
always `oneOf` with a `{type: "null"}` branch. A single body `[{"id":1},{"id":2}]` would pass the
two-sample rule by counting array elements: `required` now needs the object in at least two
distinct bodies (entry ids), and views say "N elements in M bodies" (A5 changed). First-100
sampling hides a late change of type: sampling is per (endpoint, direction, status, media type),
the schema shows used/observed, and this ADR records the position bias.

## Consequences
- `TypeSummary.object` gains `bodies` (distinct entry ids); policy `schema.maxSamples` takes the
  first 100 bodies by find number (superseded by ADR-0019: stratified windows). C6.2, C6.3.
- Any `oneOf` marks the node Uncertain (F7). DATA_MODEL emit rules and A5 updated.
- C6.2: `bodies` is a find-number set; the A18 cap keeps names first by code unit (order-free);
  secret-shaped keys are withheld first; merge laws exclude idempotence.

## Revisit when
A consumer of the exports is shown to need type arrays, or golden captures show sampling bias.
