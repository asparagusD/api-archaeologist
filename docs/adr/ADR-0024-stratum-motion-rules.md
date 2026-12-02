# ADR-0024: Stratum motion rules and the reveal timer

Status: accepted, 2026-12-02 (CD1.3). Reconstruction trigger superseded by ADR-0034 (C10.3): it plays on an endpoint's first opening in the Overview, not on an Evidence switch.

## Context

CD1.3 storyboarded import, reconstruction, reveal, selection and micro-interactions. Review
found a fixed 1.2 s reconstruction placed inside import (where the real step can take
milliseconds), paint-property animations, ranging-pole bands that read as dashes, and a
10 s reveal timer with no pause or extension, drawn as a solid ("observed") line.

## Options

1. Transform and opacity only, bound to real events or data; reveal timer from policy,
   pausable, extendable, shown as text. 2. Keep the boards, fix in code. 3. No motion.

## Decision

Option 1. Reconstruction plays only when "Group original paths" is switched on in
Evidence, on that endpoint's first three real paths from the Safe view-model; never during
import. Wipes are covers translated inside an overflow-hidden box; the hold ring is two
rotated halves; outlines grow edge by edge with scaleX/scaleY. Progress is a solid fill
scaled with scaleX. The reveal auto-hide reads `reveal.autoHideSeconds` (10, per the brief;
the key is named in ADR-0008 and is added to policy in the UI chunk), pauses on hover and
focus, offers "Keep shown", and is shown as text, not a line.

## Because

- Honest results: an animation that runs on fixed time over a finished step, or on sample
  paths, would show something that did not happen (constraint 1).
- WCAG 2.2.1 and 2.2.2: a time limit must be adjustable; moving content over 5 s needs pause.
- Transform and opacity stay on the compositor in WebView2 while the worker is busy.
- Option 3 loses the reveal's deliberate hold that SPEC 5.3 asks for.

## What the second opinion argued and how you answered it

All points accepted: 1 px pie rings and glyph strokes, the 11 px minimum, measured middle
truncation, a redrawn mark, and reconstruction taken out of import.

## Consequences

The UI chunk adds `reveal.autoHideSeconds` to policy with a test, and builds every motion
here from transform and opacity, with a reduced-motion variant.

## Revisit when

Profiling in WebView2 shows a frame drop on the selection FLIP with large lists.
