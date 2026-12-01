# ADR-0014 Padded and file-stem opaque path segments

Status: accepted, 2026-12-01 (C4.G). Supersedes the base64url shape in ADR-0009 (A20).

## Context
Gate G2 ran `npm run analyze` on a HAR recorded from public demo sites. Ad-tracking path tokens
ending in `==` printed in clear while an unpadded sibling was withheld: ADR-0009's base64url shape
`^[A-Za-z0-9_-]{32,512}$` (upper, lower and a digit) rejects the padding. A 43-character token
with `.js` was shown too, since A20 tests whole segments. Paths are never decoded (ADR-0012).

## Options
A. Keep A20 as is.
B. Allow up to two trailing `=` after the body; length bounds apply to the body.
C. B, plus test a file name's stem and show `REDACTED-<n>.<ext>`.
D. C, plus `+` from the standard base64 alphabet.
E. Withhold every segment of 32+ characters.

## Decision
C, with padding as captured: up to `redact.opaqueMaxPadding` (2) trailing `=` or `%3D` (any
case). Order: the whole segment (N4 shapes, JWT, base64url) first, then the stem of a `file`
segment (`segmentPatterns.ts`) when `redact.opaqueTestFileStem`; the extension (1–8 letters and
digits) stays visible. One predicate (`isOpaque` in `report.ts`) for the CLI and C5's `safePath`.

## Because
Under-redaction leaks, over-redaction only hides (ADR-0007). B and C close the cases observed; E
hides slugs and breaks search (ADR-0009 rejected it); A leaves a known leak.

## What the second opinion argued and how you answered it
Agree with changes. `+` fixes nothing observed (a standard-base64 token also holds `/`, which
splits it across segments): dropped. Percent-encoded padding fails like `==`: `%3D` accepted
without decoding. A JWT has dots, so the whole segment is tested before the stem (test). A UUID
inside a file name is not opaque under A20 either: not claimed here; open for C5.4.

## Consequences
Policy 0.7.0 rows `redact.opaqueMaxPadding`, `opaqueTestFileStem`; tests in `report.test.ts`.

## Revisit when
C5.4 builds `safePath`, or a capture shows another token shape printed in clear.
