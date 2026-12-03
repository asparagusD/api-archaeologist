# ADR-0029: Motion runs on CSS and the Web Animations API, with no library

Status: accepted, 2026-12-02 (C8.4).

## Context

C8.4 sets the motion language C10 builds on (`docs/design/MOTION.md`, ADR-0024). The
storyboards need enter and exit, one shared-element move (selection FLIP), a sort FLIP, a
linear hold and one reduced-motion switch; none uses a spring, drag or gesture. The app runs in
WebView2 under `style-src 'self'` (ADR-0028), with React renders and worker messages on the
main thread while motion plays.

## Options

1. CSS transitions plus WAAPI (`element.animate`), with small helpers in `src/motion/`.
2. Motion (npm `motion`) for `AnimatePresence`, `layoutId` and springs.
3. CSS only: transitions, `@starting-style`, keyframes.

## Decision

Option 1. CSS transitions for state the markup holds (press, tab underline, Base UI
`data-starting-style`/`data-ending-style`); WAAPI for what JavaScript starts (FLIP, presence,
sequences). Values are tokens in `tokens.css`, mirrored in `src/motion/tokens.ts` and tested
equal. No spring tokens: nothing uses one. Interruption: a new animation reads
`getComputedStyle`, cancels the old one and starts from that value; skipping calls `finish()`;
every `finished` is caught (`AbortError`); no request or state change waits on `finished`.

## Because

- Simplicity: FLIP and presence are about 40 lines each on WAAPI; no dependency to vet.
- WAAPI on `transform`/`opacity` stays on the compositor; Motion's layout animations run on
  the main thread. Motion's popLayout presence adds a `<style>` element that the CSP blocks
  (inferred, not checked in its source).
- Option 3 cannot measure rects for FLIP or keep an element mounted for its exit.

## What the second opinion argued and how you answered it

Agree with changes, all taken: interruption is now specified above; the reveal request runs on
a cancellable timer, never the ring's `finished` (MOTION.md rule); colour (press border, chip
fill) changes by fading a layer's opacity, so "transform and opacity only" holds; reduced
motion keeps the hold ring; selection FLIP translates only, so text never distorts.

## Consequences

- `src/motion/` holds tokens, `useReducedMotion`, `play`, `usePresence`, `flip` and
  `skippable`. A test bans other animated properties and raw durations in CSS.

## Revisit when

A storyboard needs a spring, drag or gesture, or a FLIP drops frames in WebView2.
