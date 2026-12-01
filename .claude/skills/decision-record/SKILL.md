---
name: decision-record
description: "Use when a choice in the api-archaeologist repo is architectural: hard to reverse, spans more than one module, touches security or privacy, changes a policy threshold, or adds a runtime dependency."
---

# Decision record

You decide. Never ask the user to choose and never wait for them.

1. **State the decision** in one sentence ("How should X ...?") and list 2–4 real options,
   including the one you would otherwise not consider: doing nothing or the simplest thing.
2. **Check the facts** each option depends on with the mcp-usage skill: context7 for
   library and tool behaviour (name the version you read), claude-code-docs for Claude Code
   features, the repo graph for what depends on what. Mark each fact "checked" (with its
   source) or "not checked" (with the reason).
3. **Get the second opinion.** Spawn the `second-opinion` subagent. Give it the decision
   sentence, the options, the checked facts and the relevant file paths, and name the option
   you prefer. Ask it to argue against that option and name the strongest alternative.
   Do not send it your reasoning beyond that.
4. **Decide** by this order of priorities:
   1. honest results (CLAUDE.md hard constraints 1, 2, 6);
   2. privacy and security;
   3. robustness to bad input;
   4. simplicity for one developer;
   5. performance;
   6. polish.
   Between near-equals, prefer the option that is easiest to reverse.
5. **Write `docs/adr/ADR-<nnnn>-<slug>.md`** (next free four-digit number, kebab-case slug),
   under 45 lines, with these sections in order:
   - Context
   - Options
   - Decision
   - Because
   - What the second opinion argued and how you answered it
   - Consequences
   - Revisit when
   Add the ADR's purpose to `docs/repo-graph/purposes.json` and commit it with the change it
   governs (atomic-commit skill).
6. **Report** the decision in two lines (decision; main reason) and continue working.

## Small reversible choices

They need no ADR: decide, and record the reason in the commit's `Alternatives:` line.

## Changing a decision

Write a new ADR that names the one it supersedes, and add "Superseded by ADR-<nnnn>" to the
old one. Never rewrite an accepted ADR's reasoning.
