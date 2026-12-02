# ADR-0035: Selection travel and the list sort reorder are built

Status: accepted, 2026-12-03 (C10.4b). Supersedes ADR-0033 on two points it refused: selection travel and the sidebar sort FLIP.

## Context

The C10.4 brief asks for "the selected endpoint row becoming the detail header (shared
element) on click or Enter only" and "list reorder on sort (measured, transform only)".
ADR-0033 refused both: selection is the core loop, and the list is virtualized.

## Options

1. Refuse both again (ADR-0033).
2. Build both as briefed, with the limits below.
3. Travel on click only, not Enter.

## Decision

Option 2. Travel: a click or Enter in the list (never arrows, Space, search or the section
drawing) records the row's position; a mono copy travels to the title (260 ms, translate
only) and the serif title fades in from 40%; no header rise; the title stays in the DOM.
Sort: a pointer change of the sidebar sort FLIPs rows and origin headers measured with
`getBoundingClientRect`, only when 40 or fewer drawn rows move; keyboard sorts are instant.
Tables keep ADR-0033 (the arrow turns).

## Because

The owner's brief asks for both; each stays short, interruptible and transform-only.

## What the second opinion argued and how you answered it

Agree with changes, all taken: no Space (outside the brief); Enter named as exempt from the
keyboard gate; measure rects, not `top`, and move origin headers too; no header rise, so a
first opening's reconstruction is the only other motion; the title is never removed, and a
new selection cancels the running travel.

## Consequences

MOTION.md storyboards 4 and 5 and MOTION_PLAN's rows change.

## Revisit when

Browsing by clicking feels slow, or a trace shows a frame over 50 ms: then option 1.
