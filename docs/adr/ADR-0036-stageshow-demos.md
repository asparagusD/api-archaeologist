# ADR-0036: The Stageshow demos: a hand-built looping empty-state demo, the kit only in the lab

Status: accepted, 2026-12-03 (C10.5a). Supersedes ADR-0033 on the empty-state demo ("plays once with pause and replay").

## Context

The C10.5 brief asks for a small looping cursor demo in the empty screen (how to save a HAR),
lazy-loaded, paused when hidden or off screen, a still under reduced motion; and a README demo
of the product built from our real components, development only. The Stageshow skill's kit
(MIT, ~3,800 lines for the stage tier) brings the stage, script, cursor and `film.mjs`.

## Options

1. Vendor the kit's stage tier into shipped `src/`, lint relaxed for it.
2. Hand-build (a) on `src/motion` tokens and CSS transitions; film (b) from the real app with a
   development tool, no kit in the repository.
3. Vendor the kit unchanged, excluded from type checks.
4. Keep the still drawing for (a); build only (b).

## Decision

Option 2. (a) loops (about 10 s) with a Pause that holds the frame and Play that resumes; it is
unmounted while the window is hidden or the slot is off screen; its live code is a lazy chunk;
reduced motion renders only the still. (b) is a filming tool in `tools/` that drives the real app
(real worker, a synthetic fixture) in Edge and writes a still and an APNG under `docs/media/`;
nothing of it is in `src/`, so it cannot reach the production bundle.

## Because

Option 1 ships code that fails our own gates: the kit's CSS tweens colours and sizes
(`tests/config/motion.test.ts`, ADR-0029), imports CSS from JS (blocked by the CSP, ADR-0026),
and its only pause is a virtual clock that patches page-wide timers (it would freeze the reveal
hold, SPEC §5.3). Excluding it from tests would cut a gate. Option 2 passes every gate as is.

## What the second opinion argued and how you answered it

Disagreed with option 1 for the reasons above; taken. It also asked for once per launch, as
ADR-0033 said: not taken, the owner's C10.5 brief asks for a loop; WCAG 2.2.2 is met by Pause.
The README demo must show real engine output, never faux endpoints: taken (the tool films the
real app on a synthetic fixture). Production `dist/` must hold no kit code: checked by a
test on the repo graph and a grep of a real build.

## Consequences

MOTION.md storyboard 6 and the MOTION_PLAN row change. `--dur-demo-*` tokens are added.
Neither demo is a kit stage, so `film.mjs --gate` cannot film them; both are filmed as contact
sheets with playwright-core and judged against the skill's rules by eye.

## Revisit when

The kit ships a pause that holds without global timers and CSS within our motion rules.
