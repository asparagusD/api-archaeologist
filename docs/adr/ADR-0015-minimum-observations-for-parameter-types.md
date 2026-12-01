# ADR-0015 Minimum observations for parameter types

Status: accepted, 2026-12-02 (C5.1). Amendment A23.

## Context
How should a parameter's scalar type be inferred from very few observations? SPEC F4 narrows
whenever every value fits (`page=2`, one request, is integer); F7 labels it Uncertain. The C5.1
brief asks that one observation stays string. Checked in the files: F4, F7, A5 per ADR-0006 (a
sample is a distinct body), A16, required `ParameterClaim.type`. Not checked: that OpenAPI
generators ignore `x-archaeologist`.

## Options
A. SPEC as written: narrowest fitting type from any number of samples, Uncertain below 2.
B. Policy `params.minSamplesForType` (2): narrower than string only when every value matches
A16 and the values come from at least that many distinct entries; otherwise string.
C. A in the UI, B only in exports. Empty input: no claim; string 0 of 0; or non-empty by type.

## Decision
B, a sample being a distinct entry, a `limit-type-samples` mark on a withheld type, non-empty
input. Changed from the starting position (value occurrences; no claim for an empty list).

## Because
Wire values in paths, queries, headers and forms are untyped text; narrowing them is pure
inference, and an export's `type: integer` from one request is read by generators that never
see the Uncertain label, so a wrong narrow type breaks generated clients while `string` does
not (constraints 1, 2). JSON bodies (F6, ADR-0006) keep typing from one sample on purpose: a JSON
token carries its own type on the wire, so the two rules differ by design, not by accident.

## What the second opinion argued and how you answered it
It agreed with changes. Counting occurrences let `?id=1&id=2` in one request narrow the type:
samples are now distinct entries, as A5 counts bodies. A withheld type looked like real text
and would read as confident if the threshold rose: it now carries `limit-type-samples`, so it
is Uncertain at any threshold and can be shown as "narrower type withheld, k of N". No claim
for an empty list only moved the problem to a required field: the input is non-empty by type
and throws on a caller bug; the parameter builder never makes a parameter without a value.
C was rejected: the UI and exports would disagree about one claim. Small captures lose typing
(`/users/12345` by N2 from one entry gives `{id}`: string); accepted and labelled.

## Consequences
- Policy 0.8.0 `params.minSamplesForType`; code `limit-type-samples` (a provenance limit, never
  posted per parameter). A23 makes the F4 `page` example string, Uncertain, 1 of 1, withheld.
- UI (C9.5) and exports (C7) show the withheld mark as text, never as a type.

## Revisit when
Users report string types they had to correct by hand on captures with one request per
endpoint, or exports gain a field generators read for uncertainty.
