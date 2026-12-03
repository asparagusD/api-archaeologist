# ADR-0010 Critical cross-spawn advisory and the step runner

Status: accepted, 2026-12-01 (C2.3). Revisit dates amended by ADR-0044: upgrade allowed and planned 2026-12-13, exception ends 2026-12-31. Originally: revisit due 2026-12-13: the CI audit exception for cross-spawn 7.0.6 under eslint expires that day (`tools/audit/audit.ts`, C11.3), after which `npm run audit` fails in CI.

## Context
How do we handle a critical advisory in a dev-only dependency when the fix is younger than the
two-week age rule (constraint 8, T12)? GHSA-ghv9-86vm-4v8m (gh api, published 2026-12-01): on
Windows, cross-spawn <7.1.0 can be broken out of when it runs a batch file such as `npm.cmd` with
a crafted argument. Facts, all checked: cross-spawn 7.0.6 (2024-11-18) came in through eslint
10.15.0 (range `^7.0.6`) and npm-run-all2 9.0.4 (`npm ls`); 7.1.0, 7.1.1, 7.1.2 and 8.0.0 were
published 2026-11-28 to 11-29, four releases in ~10 hours; eslint spawns only for `--init`,
`--inspect-config` and `--env-info`, with fixed arguments (read in node_modules); eslint 8 and 9
also depend on cross-spawn (`npm view`).

## Options
A. Keep both consumers, upgrade later. B. `overrides` to 7.1.2 now. C. Drop npm-run-all2 for a
small Node runner; keep eslint's 7.0.6 until 7.1.x is two weeks old. D. An older eslint.

## Decision
C, with the reviewer's changes.

## Because
Security without breaking the supply-chain rule: B installs a three-day-old release from a burst
of four, exactly what the age rule waits out, for a code path nothing reaches. C removes a
dependency the brief lets us replace, and `tools/run-steps.mjs` starts npm as `node npm-cli.js`
with no shell, so no repo script goes through cross-spawn. D is impossible.

## What the second opinion argued and how you answered it
It agreed with changes. Reachability is the same for run-s and eslint, so run-s goes for being
one dependency less that forwards arguments to `npm.cmd`, not for being exploitable: wording
fixed. "No shell" is only true for the runner; npm still runs each script line through cmd.exe:
said so in the runner header. The runner refuses a missing or foreign `npm_execpath`, treats
signal exits and spawn errors as failures, stops at the first failure and names it, with tests
in this commit. The CI audit exception (C2.6) is scoped to the path `eslint > cross-spawn` and
expires on a date written in config, without a new audit dependency. 7.1.2 turns two weeks old
on 2026-12-13, not 12-12. Prefer `npm update` inside eslint's range over an override, and review
the release diff, publisher and install scripts first. All adopted.

## Consequences
`verify`, `typecheck`, `test` and `build` use `tools/run-steps.mjs`; npm-run-all2 is removed.
cross-spawn 7.0.6 stays under eslint only and `npm audit` reports it until the upgrade; PROGRESS
records the 2026-12-13 revisit; C2.6 builds the scoped, expiring audit exception.

## Revisit when
2026-12-13 (newest two-week-old 7.1.x, diff reviewed), or a new cross-spawn consumer appears.
