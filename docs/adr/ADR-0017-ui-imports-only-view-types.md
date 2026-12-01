# ADR-0017 The UI imports only the view types

Status: accepted, 2026-12-02 (C5.5c). Confirms the provisional layer rule 3 of ARCHITECTURE.

## Context
Which engine module may `src/ui` and `src/state` import once Safe view-models exist? The rule
`ui-state-engine-view-types-only` allowed type-only imports of `src/engine/types.ts`, "provisional,
confirmed when the engine API exists"; `src/engine/view/types.ts` now holds the view-models next
to the SafeText brand. Checked: `tools/repo_graph/lib.mjs` checks direct edges only and
`allowTypeOnlyTo` is matched by path; the UI also imports types from `src/worker/client.ts` and
`protocol.ts`, which import engine internals; no rule limited UI imports from `src/worker`.

## Options
A. Keep `src/engine/types.ts` and add the view types to it. B. Allow only `src/engine/view/types.ts`
(diagnostic, summary and phase types re-exported there), delete `src/engine/types.ts`. C. Both.
A variant of A: `types.ts` re-exports `view/types.ts` wholesale, so paths never move.

## Decision
B, plus a second rule: `src/ui/**` and `src/state/**` import from `src/worker/**` only type-only,
and only from `client.ts` and `protocol.ts`. The allow-list stays one exact path; new UI-facing
types go into `view/types.ts`, and if it grows it is split behind that one entry file.

## Because
The contract sits next to the SafeText invariant, and one file cannot drift from another, as
`types.ts` and the view file's header already had. Neither rule is the I2 boundary itself: the
SafeText brand, the `as SafeText` lint ban and the exact-shape validators keep raw values out;
these rules keep the UI written against view-models rather than capture shapes.

## What the second opinion argued and how you answered it
It agreed with changes. The worker modules were an unchecked side channel around the rule: closed
by the second rule (every current UI edge fits it). A narrow path invites widening to
`src/engine/view/**` under pressure: the ADR forbids it and names the split. `Diagnostic` and
`IngestPhase` must not vanish silently: both are re-exported. Every reference to the old path
(READMEs, ARCHITECTURE, purposes, the view file header, the test helper) changes in this commit.
The wholesale re-export variant was rejected: two contract files and silent exposure of new types.

## Consequences
`src/engine/types.ts` is gone; UI, state and `tests/support` import from `src/engine/view/types.ts`.

## Revisit when
The UI needs an engine type that is not a view-model, or the view file needs splitting.
