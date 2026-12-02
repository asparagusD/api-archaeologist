---
name: design-language
description: "Use for any UI, styling, copy or motion work in the api-archaeologist repo."
---

# Stratum design language

The rules every screen follows. The handoff wins over this page; read the references when a
value is not here: `design/HANDOFF_SUMMARY.md`, `DESIGN.md`, `docs/design/SYSTEM.md`,
`docs/design/MOTION.md`, `src/styles/tokens.css`.

## Line grammar (meaning, never decoration)

- Solid = observed, dashed 4/3 = inferred, hatched 135° every 4 px in a frame = withheld,
  dotted 1/2 = uncertain. All 1 px, in `--ink`, never in `--rule`.
- Every pattern sits beside its word or a k/n count. Never on a disabled control, a focus
  ring, a link, a heading or a border for looks.
- Only these draw it: `src/ui/primitives/grammar.css` through `Evidence.tsx` (`Evidence`,
  `EvidenceRule`, `Withheld`, `WithheldRule`), `Chips.tsx` and `PresencePie.tsx`. A component
  passes an evidence level; it never picks a line. `npm run lint:grammar` enforces it.
- Patterns are gradients or SVG at the exact period, never CSS `dashed`/`dotted`. They keep
  their own ink in forced colours.

## Tokens only

Every colour, size, space, radius, border, duration and curve is a `var(--…)` from
`tokens.css` (JavaScript motion: `src/motion/tokens.ts`). No literal outside tokens.css; the
token test fails on `px`, `ms` or a colour anywhere else.

## Type: three roles

- IBM Plex Sans 13/1.4 for the interface (400, 500, 600); captions 11 caps +6%.
- JetBrains Mono 12 tabular for data: paths, values, counts, find numbers (`№ 0142`).
- Source Serif 4 in three places only: capture name, endpoint title, Key heading.
- Nothing under 11 px. Counts right-aligned. Methods are words told apart by weight and slant.

## Shape and density

- 2 px radius on controls, 0 on data surfaces, 1 px hairlines, no shadow or blur ever.
  A raised surface is a 1 px ink frame plus 8 px corner marks in `--ink-2`.
- Rows 30 (dense 26), title bar 36, Key strip 32, sidebar 320 (280 below 1280, resizes
  280–480), minimum window 1024×640. Two boxes deep at most.
- One accent (vermilion): focus, selection, current tab, drop-over, the one primary per view.
  Never on progress, loading or a revealed value.

## Button edge (exact)

28 px tall (small 24), 12 px sides, 1 px `--ink-border` edge, 2 px radius, `--surface` fill.
Hover and press: edge to `--ink`, fill `--sunken`; press moves `translateY(1px)`. Disabled:
edge `--rule`, text `--ink-3`, no movement. Dark theme only: a 1 px top inner highlight
(`--highlight-top`, ink 7%; primary `--highlight-top-primary`, accent-ink 22%). Focus: 2 px
solid accent ring, offset 2. Pressed toggle (Key): ink fill.

## Motion

- `transform` and `opacity` only, through `play`/`usePresence`/`flip` in `src/motion` or a
  CSS transition on named tokens. Micro ≤ ~200 ms, one signature ≤ ~700 ms; sequences over
  400 ms skip on any key.
- Nothing animates for keyboard input, typing, arrow keys, row hover, scrolling, numbers.
  Hover motion only under `(hover: hover) and (pointer: fine)`. Every animation shows real
  state and can be interrupted. Reduced motion: `useReducedMotion`; a 120 ms crossfade or
  nothing, the hold timer kept.

## Never

Shadows, glass, glow, gradients for shading, nested cards, pills everywhere, emoji, rainbow
method badges, a theme (parchment, sepia, maps, tools), a pattern as ornament, a hatched
disabled control, a dashed focus ring, an underline for decoration, sample data in the app.

## Copy

- Plain and exact; never more confident than the evidence. Counts, not adjectives:
  "present in 12 of 12", "seen in 3 of 5 entries", "seen in all requests".
- Never "required" for a header or query parameter; never "always", "never fails", "valid".
- Name the evidence level in words next to every inferred or uncertain claim.
- Errors say what happened, what was kept and what to do next, about the file, never the
  user ("you dropped an invalid file"): "This JSON file is not a HAR file: its log has no
  entries list."
- Headings name things; buttons are a verb and an object ("Export endpoints"); one fact, one
  wording. Redacted values read `[REDACTED]`, nothing else.
