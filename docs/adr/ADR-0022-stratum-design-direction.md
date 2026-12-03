# ADR-0022: Stratum design direction — A "Survey sheet" as the base

Status: accepted, 2026-12-02 (CD1.1). Amended by ADR-0023 (status colours; the Key toggle is Ctrl L, not K) and ADR-0037 (corner marks drawn inside the frame).

## Context

CD1.1 drew three Explorer directions at 1280x800: A "Survey sheet" (light, editorial),
B "Night trench" (dark, instrument), C "Section" (path tree). One becomes the base for the
design system (CD1.2); tokens and components make it hard to reverse.

## Options

1. A as base, borrowing from B and C. 2. B as base. 3. C as base. 4. Nothing: grammar only.

## Decision

Option 1. A light first, an umber dark theme after B; one accent, survey vermilion; data
face JetBrains Mono, UI face IBM Plex Sans, Source Serif 4 display in at most three places.
Details: docs/design/DIRECTION.md.

## Because

- Honest results first: A keeps the grammar on every claim, and the hatch always has the
  word "withheld".
- Verdigris (B) is 1.08:1 in lightness against the 2xx green; vermilion does not clash.
- B's 5-cell status meter rounds shares (3 errors of 48 fill 40 %): not honest.
- C needs an ARIA tree mixing segments and methods: costly for one developer.
- Option 4 leaves the brief's identity undone.

## What the second opinion argued and how you answered it

It chose A and would reject C (hatch without text, dropped counts, an undefined 2 px
weight, a Key column taking ~20 % width). Accepted: B's docked Key strip instead of the
popover; spelled-out status counts with continuous bars; C's path chain at 1 px; a mono
with a legible №; the Key button's open state not drawn as a focus ring. Declined: removing
the corner marks; the brief requires them, so they stay in the rule colour on panel corners
only, never on data.

## Consequences

CD1.2 builds A light and umber dark tokens with one vermilion accent; the Key is a docked
strip toggled by K; status bars are always proportional with their numbers nearby.

## Revisit when

Captures with hundreds of endpoints show the flat list fails (favouring C's tree as an
optional view), or the CD1.4 critique finds A illegible at density.
