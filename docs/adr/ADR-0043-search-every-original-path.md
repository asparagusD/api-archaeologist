# ADR-0043 The worker searches every original path of a capped row

Status: accepted, 2026-12-03 (C11.G), after the second opinion below. ADR-0017 unchanged.

## Context
How should the list search reach original paths beyond a row's cap? SPEC Feature 3: search
"must match ... the original paths"; "when nothing matches, the list must say so". A row
carries its template and up to 49 original paths (`view.maxSearchPathsPerRow` = 50 fields) and
sets `searchTruncated`, which no UI code read: searching the 50th distinct path of an endpoint
said "nothing matches" while the endpoint held it. Checked: rows are Safe view-models; the
worker keeps every candidate and its `ViewContext`; repo-graph rules keep the UI and state
from importing engine code (ADR-0017) but allow a neutral module both sides import.

## Options
A. Every capped row's paths to the UI. B. The worker answers a `search` request for capped rows.
C. Keep the cap and disclose it. D. All searching in the worker.

## Decision
B. One rule, `src/shared/searchRule.ts`, used by the list filter and the worker. The store asks
`{ type: "search", text }` when a row is capped and the text has words, one request at a time
(latest text sent when the answer comes). The worker keeps lower-cased Safe fields of capped
endpoints, built on the first search, and answers `{ type: "matches", text, endpointIds }`. The
store holds the search pending, ready or failed; the list shows "Searching every original
path" instead of "no match" while pending, says the search was incomplete if it failed, keeps
a selected capped row until the answer, and searches again when rows load after text.

## Because
Honest results first: "nothing matches" must be true. B keeps ordinary rows instant and UI
memory bounded. A costs UI memory ADR-0008 capped; C keeps a wrong answer; D adds a round trip
per keystroke for every row. Measured (Node 24, Ryzen 5 5600X, 150,000 originals in 3
endpoints): first search 522 ms (indexing), then 0–2.5 ms per search, on the worker thread.

## What the second opinion argued and how you answered it
Agree with changes. Selection dropped while pending: kept until the answer. A false "nothing
matches" while pending or after a refused reply: pending and failed states, each with its own
words. No search after rows load: added. Unbounded work per keystroke: one request in flight,
fields lower-cased once, cost measured. Two copies of the rule: one shared module instead.
"50 paths" was wrong: the template plus 49. `listCounts` ignored deep matches: threaded.
Recorded, not changed: the first search numbers capped endpoints' `REDACTED-n` segments, so
numbering can depend on whether search ran first; it stays consistent within a session.

## Consequences
A capped row can appear a moment after the others; search sees only Safe text.
## Revisit when
Rows stop being searched in the UI, or captures routinely exceed ARCHITECTURE's budgets.
