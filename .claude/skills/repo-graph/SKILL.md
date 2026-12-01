---
name: repo-graph
description: "Use when files are added, removed or renamed or their imports change in the api-archaeologist repo, at the start of every chunk, and before risky edits."
---

# Repo graph

1. **Read** every new or changed file in full. Never guess a purpose from a file name.
2. **Update `docs/repo-graph/purposes.json`**: one line saying what the file really does.
   Keys ending in `/**` are only for vendored or asset folders.
3. **Rebuild**: `npm run graph`.
4. **Check**: `npm run graph:check`. It must pass before any commit:
   - drift → rebuild and stage `graph.json` and `REPO_MAP.md`;
   - purpose missing or stale → fix `purposes.json`;
   - unresolved import → fix the import or the file;
   - forbidden edge → see step 6.
5. **Before a risky edit** (shared module, worker protocol, engine public types, platform
   module): run `npm run graph:query -- <file>` and list its direct and transitive
   dependents in your plan; check each of them after the edit.
6. **A forbidden edge is a design problem.** Raise it, record the decision (decision-record
   skill) and fix the design. Never relax `tools/repo_graph/rules.json` quietly; any rule
   change needs its own decision record and commit.
7. **At the start of every chunk**: `npm run graph:check` and report the one-line summary.
