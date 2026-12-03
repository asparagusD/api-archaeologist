# ADR-0044 Renew the cross-spawn audit exception to 2026-12-31 as a fallback

Status: accepted, 2026-12-03 (C11.10), after the second opinion below. Amends ADR-0010's revisit
date; ADR-0010's reasoning is unchanged.

## Context
The CI audit exception for GHSA-ghv9-86vm-4v8m (cross-spawn 7.0.6, dev only under eslint) ends
on 2026-12-13 (`tools/audit/audit.ts`). The owner asked to renew it before it expires. Facts,
checked 2026-12-03: `npm ls` shows only eslint 10.15.0 > cross-spawn 7.0.6; `npm audit` reports
only this advisory (fix >=7.1.0); 7.1.2 was published 2026-11-29T03:57Z, so constraint 8 allows
it from 2026-12-13; eslint 10.15.0 and 10.16.0 both declare `^7.0.6`, so `npm update` can take
7.1.2 with no override. CI (`ci.yml`) runs on push and pull request only, with no schedule.
Not checked: the 7.1.2 diff, publisher and install scripts (review due at the upgrade).

## Options
A. Do nothing: the first push after 12-13 fails CI until the upgrade.
B. Renew to 2027-01-13. C. Renew to 2026-12-31. D. Override to 7.1.2 now.

## Decision
C as a fallback, with the upgrade planned for 2026-12-13: review 7.1.2, `npm update
cross-spawn` (no override, no eslint bump), check the lockfile diff touches only cross-spawn,
remove the exception, `npm run audit` green. The reason string now reads true for the whole
period.

## Because
Security first: the shortest renewal that keeps an urgent fix from being blocked between
12-14 and the upgrade. D breaks constraint 8 (7.1.2 is four days old) and ADR-0010's preference
for `npm update`. A blocks the next fix behind a review. B lowers the pressure for no gain.

## What the second opinion argued and how you answered it
Agree with changes. The end date forces nothing because CI has no schedule: the plan is the
12-13 upgrade, 12-31 only the fallback, written as a dated PROGRESS entry. The old reason
("fix under two weeks old until 2026-12-13") would turn false: rewritten. The lockfile age check
promised by 12-13 must not slip silently: it stays tied to the upgrade, now due by 12-31 at the
latest, said in PROGRESS. Do not chase a newer 7.1.x that resets the age clock. A weekly CI
schedule was offered: not added, recorded here as the fix if the fallback date is missed.

## Consequences
CI stays green through 2026-12-31 for this one advisory and path; any other advisory or
dependent still fails. The end date is checked only when something is pushed.

## Revisit when
2026-12-13 (upgrade allowed), 2026-12-31 at the latest, or a new cross-spawn dependent appears.
