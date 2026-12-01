# ADR-0013 N4 sibling comparison

Status: accepted, 2026-12-01 (C4.4). Clarifies ADR-0005 (its two-hex sentence) and A19.

## Context
A19: an N4 shape (ULID or 24-128 hex) becomes a placeholder when 2+ distinct values occur in that
position "with origin, method and all other segments identical (after N1/N2)". ADR-0005 also says
two varying hex segments normalize once the order is fixed, which that wording cannot give:
`/a/H1/b/H2` and `/a/H3/b/H4` differ in the other position too. The chunk rule: a false merge is
the worst mistake; when in doubt keep paths apart and say "possibly dynamic".

## Options
A. Raw: other N4-shaped positions must be identical, as A19 is written.
B. By shape: other N4-shaped positions compared as "an N4 shape" (masked), one pass.
C. Iterate to a fixpoint.
D. Mask only when every N4 position in the group varies.

## Decision
A. Other positions are compared as written after N1/N2; an N4 position needs 2+ distinct values
of one sub-kind (all hex or all ULID) among those siblings, else it stays literal with a
"possibly dynamic" note. Two positions that only ever vary together stay apart.

## Because
A is the literal A19 rule and the weaker claim (constraint 2). B treats differing segments as
identical, backs two placeholders with the same two samples, and can merge a hash route with a
version-id route; C and D add machinery for the same stronger claim.

## What the second opinion argued and how you answered it
Agree with changes to B, naming A as the strongest alternative when long hex may be tokens or
hashes. Answered by choosing A. Adopted its safeguards: hex and ULID never count together,
each entry lands in exactly one template (test), each placeholder shows its own distinct count,
and tests for all-four-differ, one-position-varies, hex beside ULID and hex beside a literal.

## Consequences
ADR-0005's two-hex test expects two candidates marked "possibly dynamic", not one template.
`src/engine/endpoints/normalizePaths.ts`.

## Revisit when
Golden captures show nested ObjectId or ULID resources left split in ways users must merge by hand.
