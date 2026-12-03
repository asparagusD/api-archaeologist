# ADR-0033: The C10 motion plan: what moves, what never does, and a pointer-only gate

Status: accepted, 2026-12-02 (C10.1). Superseded in part by ADR-0034 (the reconstruction's trigger and length), ADR-0035 (selection travel and the sidebar sort reorder are built) and ADR-0036 (the empty-state demo loops).

## Context

Only the reveal ring moves today (MOTION.md, ADR-0029). Conflicts: selection travel runs on the
most frequent click; sort FLIPs meet virtualized and grouped rows; CSS can't see keystrokes.

## Options

1. Every storyboard as drawn.
2. Storyboards minus what fails the frequency or function gate; a root `data-input` attribute.
3. Cut further: also the reconstruction and its switch, the demo, the switch thumb.
4. Only the signature moments (the simplest).

## Decision

Option 2, as tabled in `docs/design/MOTION_PLAN.md`. Refused, against the handoff: selection
travel and header rise, sidebar sort FLIP, table sort FLIP (the arrow turns instead). Added:
the switch thumb. The empty-state demo plays once with pause and replay, after its storyboard
is written. Import lifts never queue behind finished work.

## Because

Honest results: each kept animation follows a real event, and the reconstruction ends with
every original path still listed (constraint 6). Endpoint clicking is the core loop: 260 ms on
each click delays reading. One attribute keeps keystrokes instant without per-component code.

## What the second opinion argued and how you answered it

Agree with changes. Taken: lifts never queue (a 200 KB capture would wait 1.6 s); the gate is
one capture-phase listener that writes on change and exempts event-driven motion and the
keyboard reveal wipe; the table sort FLIP is cut. Not taken: cutting the reconstruction and the
demo, which the C10 brief names as its two signature moments and first demo; the reconstruction
shows a grouping the capture has, not work, and Space shows its end state at once. The switch
thumb stays: a jumping thumb is the one teleport left in the controls.

## Consequences

C10.3a adds the Evidence "Group original paths" switch; C10.3b adds `--dur-converge`. G6 now
reads: reduced motion shows no transform, and no opacity animation over `--dur-crossfade`.

## Revisit when

Users say selection feels abrupt, or a frame trace shows a lift or settle over 50 ms.
