---
name: evidence-integrity
description: "Use for any code in src/engine, any export code and any UI that shows analysis results in the api-archaeologist repo."
---

# Evidence integrity

The product's promise (SPEC §1.2, CLAUDE.md constraints 1, 2, 6): nothing inferred is ever
presented as confirmed.

## Rules

1. **Every value is a Claim with provenance.**
   - Observed: carries the entry ids (find numbers) it was seen in.
   - Inferred: carries the rule id that produced it and its k-of-n support.
2. **No provenance, no render and no export.** A value without provenance is a bug, not a
   default.
3. **Evidence level is derived, never scored.** It is computed from the provenance (SPEC
   Feature 7: Observed once, Observed multiple times, Inferred from multiple samples,
   Uncertain). No percentages, confidence numbers or made-up scores.
4. **All thresholds come from `src/engine/policy.ts`.** No magic numbers for limits, sample
   counts, normalization or redaction anywhere else.
5. **When two readings are possible, choose the weaker claim**: keep paths separate, widen
   the type, mark "Uncertain", or omit.
6. **Outputs are deterministic.** Sort every collection by a stable key so results, exports
   and snapshots can be diffed.
7. **A test that needs the engine to "know" something not in the fixture is a wrong test.**
   Fix the test or the fixture, not the engine.
8. **UI copy never upgrades a claim.** "required" becomes "present in 12 of 12"; "the API
   accepts" becomes "observed in this capture"; never "always", "must" or "supports" about
   the API.
9. **Progress and animation show real state only.** No fake progress, no simulated steps,
   no animation implying work that is not happening.

## Before committing

- Grep the diff for numbers that look like thresholds outside `policy.ts`.
- Every new rendered or exported field: point to its provenance in the code.
- Every new inference: a test with the fixture showing its k-of-n support.
