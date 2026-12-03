# ADR-0007 Redaction and export defaults

Status: accepted, 2026-12-01 (C1.4). Decision D7. Extended by ADR-0009 (URL paths, userinfo) and ADR-0016 (value detectors, coverage). Partly implemented: the §5.3 export option to include original values (off by default, warning, resets after each export) is not built (product gap, C10.7).

## Context
How are secrets redacted, and what do exports contain by default? §5.2 lists header names and
whole-name parameter matches; §9.4 says `tokenizer` must not be redacted; §5.3 requires a
single-value reveal and an off-by-default originals option. Facts: the SPEC text and the
anchored, bounded value patterns in DATA_MODEL (checked in the files).

## Options
Shared: redaction at the worker boundary (marks early, Safe projection late), single-value
reveal (A13), exports with schemas and type skeletons and observed values opt-in (A7), one
OpenAPI document per origin (A1). Name matching differs:
A. Starting position: case-insensitive substring. B. §5.2 whole name, extended list.
C. Word match: split into words; redact if a word or two adjacent words joined equal a term.

## Decision
C. Changed from the starting position: substring would redact `tokenizer` (fails §9.4) and
`passwordless`.

## Because
Privacy outranks polish, and over-redaction hides a value while under-redaction leaks one: C
catches `authToken`, `x-csrf-token`, `user_password` that B misses, and stays a superset of §5.2.

## What the second opinion argued and how you answered it
It agreed with changes. "Word" was underspecified: the splitter is ASCII-only, splits on non-
alphanumerics, lower-to-upper and letter–digit boundaries, keeps acronym runs together until the
last capital (`APIKey` → `api`, `key`), lower-cases without locale, and redacts outright any name
longer than 256 characters; each case is pinned in tests. Single-word cookies leaked
(`PHPSESSID`, `JSESSIONID`): every cookie value is redacted, as the Cookie headers already are,
and `sid`, `passwd`, `pwd`, `otp`, `signature`, `credentials` join the list. Accepted
over-redaction (`token_type`, `nextPageToken`) is visible: each redaction records the rule that
fired, shown in the Overview and the export report, with fixtures for both directions.

## Consequences
- A14 changed; policy rows `redact.*` updated; ExportBundle report gains `rule`. C5.3, C5.4.
- Exports: one document per origin; no observed values unless switched on, originals need a
  second switch that resets after each export (§5.3).

## Revisit when
Users report hidden values they needed, or a capture leaks a secret the rules missed.
