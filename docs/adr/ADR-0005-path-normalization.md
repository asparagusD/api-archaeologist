# ADR-0005 Path normalization

Status: accepted, 2026-12-01 (C1.4). Decision D5. Two-hex case clarified by ADR-0013 (C4.4).

## Context
Which path segments become placeholders? Feature 2 allows only N1 (UUID), N2 (5+ digits) and N3
(final-segment integers with 2+ values) and keeps every segment that mixes letters and digits
literal; CLAUDE.md constraint 2 says keep paths separate when unsure. Facts: the SPEC text
(checked in the file); the ULID format, 26 Crockford base32 characters with a first character
`0`–`7` (not checked against the ULID spec; taken from the reviewer, pinned by tests).

## Options
A. Starting position: strong patterns always (UUID, ULID, 5+ digits, long hex); short integers
   with 2+ sibling values; slugs never.
B. SPEC exactly: N1, N2, N3 (N3 compared after N1/N2, A11).
C. B plus N4: a ULID or a hex string of 24+ characters is normalized only when 2+ distinct values
   occur in that position with origin, method and all other segments identical.
D. Never normalize.

## Decision
C. Changed from the starting position: ULID and long hex need sibling evidence, and short
integers stay final-segment only (N3), as SPEC says (`/products/2025/special` stays literal).

## Because
Honest results first: N4 never merges on one sample, keeps every original path (constraint 6) and
is labelled inferred, so it is a weaker claim than A. B is honest too but makes every MongoDB- or
ULID-keyed resource its own endpoint; D drops the SPEC's required normalization.

## What the second opinion argued and how you answered it
It agreed with changes. N4 overrides Feature 2's mixed-character rule, so it needs an amendment:
recorded as A19. With two varying hex segments neither would ever normalize unless the order is
fixed: N1, then N2, then N4 compared after N1/N2, then N3 compared after all three, applied once
(no fixpoint), with a two-hex-segment test. The ULID pattern is anchored
`^[0-7][0-9A-HJKMNP-TV-Z]{25}$` (upper case only; lower-case stays literal) and hex is
`^[0-9a-fA-F]{24,128}$`. Hex segments are often tokens: normalized values go through the value
patterns and A7 keeps them out of exports by default. A hyphen-less UUID is treated as hex and so
needs two samples, unlike N1; documented.

## Consequences
Policy rows `normalize.n4Ulid`, `n4HexMinLength` (24), `n4MinDistinct` (2); `Segment.rule` gains
`N4` (C4.3, C4.4). Tests: every Feature 2 example, the two-hex case, ULID look-alike slugs.

## Revisit when
Golden captures show N4 merging distinct resources, or leaving a common ID shape unmerged.
