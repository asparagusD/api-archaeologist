# ADR-0016 Value detectors and redaction coverage

Status: accepted, 2026-12-02 (C5.4). Extends ADR-0007; amendment A24.

## Context
Which values are hidden whatever their name, and where is redaction applied? ADR-0007 has
JWT and Bearer; the C5.4 brief adds Basic, key prefixes and long hex or base64url. Checked:
ADR-0007/0009/0014, SPEC §5.2–§5.4, A7, A14, A15, A20, T5, T6, T16; vendor prefixes on official
pages: docs.stripe.com/keys, docs.github.com (about-authentication-to-github), docs.gitlab.com
/security/tokens, docs.slack.dev/authentication/tokens, docs.aws.amazon.com IAM identifiers,
github.blog (npm's new access token format). Not checked: AWS secret key formats.

## Options
A. ADR-0007 only (JWT, Bearer), whole values. B. Detectors `bearer`, `basic`, `jwt`, `key-prefix`,
`opaque-hex` (32–512, one case, a letter and a digit), `opaque-base64url` (ADR-0014 shape), on
whole values and on tokens in text. C. B plus ULID and 24-hex on every value.

## Decision
B, with coverage widened: detectors also on JSON keys and cookie names; absolute URLs anywhere
(header values, query and form values, JSON strings, text) go through the URL redactor; text
tokens after a name term (`= : " ' > ;` or spaces between) are hidden, so XML, multipart and
`password=` text are covered; malformed JSON is redacted as text from its first error; cookie
names kept, each value hidden, a segment without `=` hidden whole (A24); fragments with `=`
read as pairs, otherwise as path segments. Prefixes not confirmed on vendor pages are left out.

## Because
Most leaks come from where redaction runs, not from how many shapes exist. Paths are exported by
default, values only when the user opts in (A7), so paths withhold ULIDs and 24-hex as
`REDACTED-<n>` (ADR-0009) while values keep identifiers readable (C hides most `_id`s).

## What the second opinion argued and how you answered it
It agreed with changes. It found leaks in B as first written: a URL with `api_key` inside a JSON
string or `Link` header, XML and multipart names, bare-key JSON, secret-shaped JSON keys reaching
exports as property names, `Cookie: <value>` without `=`: each is now covered and tested. It
asked to amend §5.2 for the cookie display (A24), to require a letter and a digit in one case for
hex, to cite each vendor prefix (three dropped), and to state the path-versus-value reason. Four
commits were suggested; the brief fixes a = detectors, so three: detectors, structured
locations, bodies. Accepted: prose such as "password policy" hides "policy".

## Consequences
New policy rows under `redact`; C6 drops secret-shaped keys from schemas; C7 reports each rule.

## Revisit when
A capture leaks a value through a location or shape not listed here.
