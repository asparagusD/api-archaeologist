# ADR-0012 Observed path extraction

Status: accepted, 2026-12-01 (C4.1).

## Context
Endpoint discovery groups by origin, method and path (SPEC Feature 2, A1). The standard URL parser
rewrites paths: checked in Node 24.14.0, `/a/../b` → `/b`, `/%2e%2e/x` → `/x`, `/a b/é` →
`/a%20b/%C3%A9`, a tab inside the path is removed, `\` becomes `/`. Grouping on that output would
merge paths that were never observed (constraints 1, 6). The engine runs in Chromium/WebView2 and
Node, whose parsers differ at the edges (DEBUG_LOG C3.4). Not checked: what Chrome writes into
`request.url` for dot segments (no real capture may be used).

## Options
A. Parser `pathname` / `search`.
B. Cut path and query from the URL text; the parser gives validity and the origin.
C. B, but exclude any entry whose cut path differs from `pathname`.
D. Raw path for display, parser path for the grouping key.

## Decision
B with a strict guard. The cut is used only when the trimmed text is `scheme://authority...` with
no `\`, tab, CR or LF anywhere, at most one `@`, and the cut host (lower-cased) equals the
parser's host with or without the explicit default port. Otherwise the entry is excluded from
discovery with `ambiguous-url` (warning) and kept as evidence. Path segments split on `/` only,
empty and trailing segments kept, nothing decoded; an empty path is `/` (RFC 9110 §4.2.3).

## Because
B keeps the observed path while the guard prevents a second, disagreeing parse from inventing one.
C excludes ordinary paths with spaces or `{`; D groups on a path that was not observed; A merges.

## What the second opinion argued and how you answered it
Agree with changes. A hand-written cutter misreads `https://a.test\admin` (parser: path `/admin`)
and would report `/`, a path never seen: adopted the strict guard and a test per shape
(`https:a.test`, `https:\\`, tabs or newlines in scheme or host, two `@`, IDN, `:0443`). Two query
representations would be ambiguous: the decoded `request.query` (A4) stays the only source for
parameter inference; raw pairs are the observed form for display only. A6 `{`/`}` encoding now
must be applied when templates are rendered, and A20 path redaction runs on these raw segments.

## Consequences
`src/engine/endpoints/url.ts`; diagnostics `ambiguous-url`, `non-http-scheme`. IDN hosts written
in Unicode are excluded until a capture shows them (Chrome writes punycode, not checked).

## Revisit when
A synthetic or golden capture shows `ambiguous-url` on more than a handful of ordinary entries.
