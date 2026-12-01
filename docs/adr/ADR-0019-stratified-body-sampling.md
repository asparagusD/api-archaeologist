# ADR-0019 Stratified body sampling

Status: accepted, 2026-12-02 (C6.4). Supersedes ADR-0006's "first 100 bodies by find number".

## Context
How are bodies chosen when a group (endpoint, direction, status, media type; A2) has more JSON
bodies than `schema.maxSamples` (100)? SPEC F6 caps the bodies used, asks for "used of observed"
and marks a limit Uncertain. ADR-0006 took the first 100 by find number and recorded the bias
toward early traffic; the C6.4 brief asks for an even spread. Facts (checked): the summary merge is
commutative and associative (C6.2 properties), so the result depends only on which bodies are
chosen; the A2 key has no query string, so alternating requests share a group.

## Options
A. Even stride: indices floor(i·n/k). B. First k (ADR-0006). C. Even stride with both ends fixed.
D. No cap (breaks SPEC F6). E. Stratified: one body per find-number window [i·n/k, (i+1)·n/k), the
first and last fixed, a fixed integer mix choosing the offset inside the other windows.

## Decision
E. Chosen before parsing; a chosen body that does not parse is counted, not replaced.

## Because
Honest results: E covers the whole capture like A and keeps the newest body (C), but a periodic
pattern cannot line up with its picks. A and C alias: 200 bodies alternating `{a}` and `{b}` give a
stride of 2, every pick is `{a}`, and `a` reads as present in 100 of 100. Deterministic and
independent of processing order, since windows are by find number.

## What the second opinion argued and how you answered it
It agreed with changes: A never uses the last n/k bodies and aliases on periodic traffic (the
failure above), so E with both ends fixed; "used" was ambiguous, so the record is chosen, parsed
and observed; the limit only on the root would leave children "Inferred from multiple samples"
against F6, so every node and every `required` claim of a sampled group carries `limit-samples`.
All three were adopted and tested (alternating shapes at 2k, every node Uncertain).

## Consequences
- `SchemaGroup.sampled` is `{ observed, chosen, parsed }`; views and exports say "p parsed of k
  sampled of n observed". Bodies past the cap are outside the G4 soundness property.
- E can still miss a shape that occurs in under n/k consecutive bodies; the label says so.

## Revisit when
A real capture shows a shape the picks miss, or exports need a reproducible seed per capture.
