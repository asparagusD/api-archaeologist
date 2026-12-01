# ADR-0009 Redaction of URL paths, userinfo and URL-valued fields

Status: accepted, 2026-12-01 (C1.G). Extends ADR-0007; supersedes nothing. Base64url shape superseded by ADR-0014 (padding, file stems).

## Context
How are secrets inside URL paths and userinfo redacted? The G0 review found that `safeUrl`
redacted only query values, so a one-off `/password-reset/<token>` or `/hooks/<secret>` reached
templates, search text, original URLs, OpenAPI path keys and Markdown, which exports include by
default (A7), breaking hard constraint 4. §5.2 says nothing about paths; Features 2 and 9 require
original paths to be visible. Not checked: how often real APIs put secrets in paths; how OpenAPI
tools treat `[` `]` in path keys (avoided below).

## Options
A. Userinfo always redacted; value patterns on every path segment; opaque literal segments
   withheld as numbered markers. B. Only userinfo and value patterns. C. Withhold every literal
   segment longer than N characters. D. Nothing beyond ADR-0007.

## Decision
A, with the reviewer's five changes. In every URL-valued field (request URL, `redirectURL`,
`Referer`, `Location`, `Content-Location`, `Origin`): userinfo becomes `REDACTED@`; the value
patterns run on every path segment; `;name=value` path parameters follow the name terms; a
literal segment matching the N4 shapes (hex 24–128, ULID) or a base64url token of 32+ characters
containing an upper-case letter, a lower-case letter and a digit is withheld as `REDACTED-<n>`,
numbered per origin by distinct value. Each withholding records its rule (ADR-0007) and can be
revealed like any redacted value.

## Because
Privacy outranks polish: B leaves hex and token segments readable; C hides ordinary slugs and IDs
and breaks search for little gain. A hides values that look like secrets and keeps paths readable.

## What the second opinion argued and how you answered it
It agreed with changes, all adopted. Numbering per endpoint made two tokens on one path collide as
the same OpenAPI key: numbering is per origin by distinct value, with a collision test and the
two-method case. Long slugs matched the base64url rule: it needs mixed case plus a digit, and a
slug fixture pins slugs as literal. Referer and Location leaked the same token: all URL-valued
fields use the rules. `[` `]` are reserved in URL paths: the marker is `REDACTED-<n>`. The rule is
amendment A20. Over-redacting a one-off ObjectId is accepted and shown with its rule.

## Consequences
`safeUrl` and `safePath` in `src/engine/safe.ts` (C5.4); policy rows `redact.urlFields` and
`redact.opaqueSegment*`; THREAT_MODEL T16; fixtures (C5.6). Withheld segments are hatched.

## Revisit when
Golden captures show slugs or IDs withheld often enough to hurt search, or a secret shape slips by.
