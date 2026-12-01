---
name: debug-protocol
description: "Use whenever a build, test, lint, check, CI run or manual check fails in the api-archaeologist repo."
---

# Debug protocol

1. **Reproduce.** Record the exact command, the full output, and expected versus actual.
2. **Isolate the layer**, in this order: fixture → engine (reproduce with
   `npm run analyze -- <fixture.har>`) → worker protocol → state → UI → Tauri shell.
   - `npm run graph:query -- <file>` for the file's neighbours and dependents.
   - Use the mcp-usage skill for evidence: context7 when a library behaves unexpectedly;
     playwright and chrome-devtools when the failure is in the running app.
3. **Hypotheses.** Up to 3, ranked; for each, the evidence that would confirm or refute it.
   Test one at a time.
4. **Instrument.** A focused failing test first. Temporary logs must never print capture
   values (names, counts and find numbers only).
5. **Smallest fix** that makes the failing test pass.
6. **Verify.** Rerun the failing command, then the standard checks. Remove temporary logging.
7. **Record** in `docs/DEBUG_LOG.md`: symptom, command, hypotheses and their results, root
   cause, fix, commit.

## Stop rule

Three refuted hypotheses, or the same error twice after a "fix": stop and report what was
tried, what was ruled out and what is still unknown.

## Never

- Skip or delete tests.
- Add `@ts-ignore`, an eslint disable or `#[allow(...)]` to hide a problem.
- Loosen a policy threshold to make a test pass.

Fixes are their own commits (atomic-commit skill).
