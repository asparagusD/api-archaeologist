# Product

<!-- impeccable:product-schema 1 -->

Written by `/impeccable init` in C8.1 from `docs/SPEC.md`, `docs/SPEC_AMENDMENTS.md`,
`docs/design/BRIEF.md` and `design/HANDOFF_SUMMARY.md`. There was no interview: CLAUDE.md
tells the build never to stop and ask. Lines marked *(inferred)* are our reading of those
documents, not something the owner stated. SPEC wins over this file.

## Platform

web

A Tauri 2 desktop app whose whole interface is a web page in WebView2, Windows 10/11 x64
first. A browser build of the same page exists for automated tests (SPEC A10). It uses the
web design language, not native Windows controls; only the window frame is native (ADR-0008).

## Users

From SPEC §1.4:

- Developers integrating with a service that has no published API documentation.
- Developers inheriting or maintaining a front end whose back-end API is undocumented.
- Technical writers and QA engineers who need a starting point for API documentation.
- Engineers who must document internal APIs without sending traffic to third parties.

Situation *(inferred)*: at a desk, with a HAR file they exported from browser DevTools,
reading for minutes to hours, going back and forth between endpoints and keeping their
hands on the keyboard. They already know DevTools' Network panel.

## Product Purpose

Reverse-engineer an undocumented HTTP API from one browser HAR capture: discover and group
endpoints, extract parameters and bodies, infer JSON schemas, and export OpenAPI 3.1 (JSON,
YAML) and Markdown (SPEC §1.1, §2.1). Success *(inferred)*: developers can build an
integration, and writers and QA can start documentation, from the export without being misled
by anything the capture did not show.

## Positioning

A documentation and understanding tool that describes what one capture shows; not a traffic
interceptor, crawler, API client, security scanner or testing tool (SPEC §1.3). It separates
what the capture observed from what the tool inferred, and never presents an inference as
confirmed API behaviour (SPEC §1.2). Every claim carries its evidence level and observation
count and can be traced to the find numbers of its source entries. It is fully local: no
network, no account, no LLM, $0 (SPEC §2.2).

## Operating Context

- Input: one `.har` file exported by the user, held only in memory; it is untrusted and holds
  live secrets (CLAUDE.md constraints 3 and 4).
- Output: files written only where the user chooses, through a save dialog (Feature 8).
- One workflow: import, validate, extract, group, infer, present, export (SPEC §2.1).
- Window from 1024×640 (minimum) to large monitors, light and dark themes, at 100–150%
  display scaling.

## Capabilities and Constraints

- Endpoint list with search, method and origin filters, sort by request count (SPEC Feature
  3); detail tabs Overview, Parameters, Headers, Request, Response, Schema and Evidence
  (handoff Screens, refining SPEC §6.1); original paths and full URLs are shown in Evidence and
  the Overview path chain (SPEC §6.4).
- Secrets redacted by default everywhere; one value at a time can be revealed by a deliberate
  act: press and hold, or focus, Enter and confirm (SPEC §5.3, A13, SYSTEM.md). Exports carry
  structure by default; "Include observed values" and, only with it, "Include original secret
  values" are two separate opt-ins, off by default and reset after each export (A7, §5.3).
- Captured text is never rendered as markup; no `innerHTML` (constraint 3).
- No network API in the page; strict CSP (`style-src 'self'`, `font-src 'self'`); fonts and
  icons bundled (constraint 5).
- Out of scope: replay, crawling, interception, fuzzing, scanning, AI descriptions, cloud,
  collaboration (SPEC §10).

Terminology (CLAUDE.md, Shared concepts): capture, entry, find number, origin, endpoint
candidate, claim, evidence level, diagnostic, Safe view-model, line grammar.

## Brand Commitments

- Name: API Archaeologist. Design language: Stratum (ADR-0022).
- The line grammar is binding: solid = observed, dashed = inferred, hatched = withheld,
  dotted = uncertain; never decoration; a key always one click away (BRIEF.md).
- Not themed: no parchment, sepia, treasure maps or tools of the trade (BRIEF.md).
- Voice *(inferred from SPEC and the handoff copy)*: plain, exact, never more confident than
  the evidence; counts instead of adjectives ("seen in 3 of 5 entries"), no hype.

## Evidence on Hand

- Synthetic fixtures only (`tests/fixtures/`, `api.example.test`); no real capture, customer,
  testimonial or benchmark exists, and none may be invented.
- Design source of truth: `design/HANDOFF_SUMMARY.md`, `design/handoff/`, `design/screens/`.
- No logo beyond the app mark drawn in the handoff (stepped section, D01).

## Product Principles

1. **Never more than the evidence.** Each statement is observed or labelled inferred with its
   count; when unsure, keep separate, widen, or omit (CLAUDE.md constraints 1 and 2).
2. **Secrets stay withheld by default.** Showing a value is the user's deliberate act, never
   a side effect.
3. **Traceable to the source.** Every fact leads back to a find number.
4. **Local and silent.** Nothing leaves the machine; the app makes no request.
5. **Keyboard-complete reading** *(SPEC §6.5 requires keyboard use; the preference is
   inferred)*. Fast, dense, predictable, in the Network panel's vocabulary.

## Accessibility & Inclusion

WCAG AA contrast in both themes (C8 chunk brief; contrast computed in SYSTEM.md); every
action by keyboard with a visible solid focus ring (SPEC §6.5);
meaning never carried by colour or line pattern alone (a word or k/n count beside it);
reduced motion honoured; Windows forced colours checked in C11.1 (handoff, Gaps).
