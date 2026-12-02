# ADR-0025 Design hooks stay off; detectors run by hand

Status: accepted, 2026-12-02 (C8.1).

## Context
Should Impeccable's design-detector hook or the taste skill's Stop hook (removed in C0.2) run
automatically? C8.1 rule: only if offline, no API key, and it only reads files and reports.
Checked (`impeccable/reference/hooks.md`): the hook runs the engine unsandboxed with network
access, writes a dedup cache and config, and `hooks on` writes `.claude/settings.local.json`.
Checked (claude-code-docs, hooks#workspace-trust): settings hooks run outside the Bash sandbox
and, in `-p`/SDK sessions, without a trust dialog. The taste hook runs `gate.mjs`, landing-page
checks that block the turn while FAILs remain. No API key is needed. Measured: the engine's
update check ran once and is cached (`~/.impeccable/update-check.json`); `context` and two
`detect` runs on synthetic prototypes opened no TCP connection (5 ms sampling, not proof).
`detect --help` (engine 0.1.33) lists `--changed`, which also scans tests.

## Options
A. Both off; run `impeccable detect --json <explicit UI paths>` by hand once per UI subchunk.
B. Impeccable hook on. C. Hook on behind a firewall rule. D. Do nothing, record nothing.

## Decision
A. `impeccable hooks off` wrote `hook.enabled: false` to `.impeccable/config.json`.

## Because
Neither is proven offline, but B also writes files and Claude settings on every edit and runs
unattended in `-p` sessions; A is attended, scoped to named paths, once per subchunk. C changes
the machine outside the repo. D drops a free check (contrast, overflow, token drift). The taste
gate enforces marketing-page rules SKILL_NOTES rules out for product UI. A is easiest to reverse.

## What the second opinion argued and how you answered it
Agreed with changes. Manual runs use the same unsandboxed engine: measured once, reason worded
as "not proven offline". `--changed` might be invented: it exists but scans tests, so paths are
explicit. `hooks on`, `update` and `doctor` could rewire the hook: banned. Local detector state
must not reach the repo: git-ignored.

## Consequences
- design-review runs `impeccable detect --json src/ui src/styles src/lab` (existing folders
  only); never `.`, `tests/`, fixtures or goldens.
- No `impeccable hooks on`, `update` or `doctor` without a new ADR; skill 4.12.1 and engine
  0.1.33 stay pinned; `.impeccable/config.local.json` stays absent and git-ignored.

## Revisit when
Impeccable documents an offline, read-only hook mode, or a measured run shows traffic.
