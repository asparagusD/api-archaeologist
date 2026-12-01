---
name: atomic-commit
description: "Use before every git commit in the api-archaeologist repo."
---

# Atomic commit

1. **Standard checks green.** Run `npm run verify` (until the scaffold adds it:
   `npm run graph:check`). Do not commit on red; use the debug-protocol skill.
2. **Graph.** If files were added, removed or renamed, or imports changed, update
   `docs/repo-graph/purposes.json` and run `npm run graph` (repo-graph skill).
3. **Progress.** Tick the subchunk in `docs/PROGRESS.md` in this same commit.
4. **Stage explicit paths.** `git add -- <path> <path> ...`; never `git add .` or `-A`.
5. **Review the staged change.**
   - `git diff --staged --stat`: only the intended files.
   - `git diff --staged`: read it as a reviewer would.
6. **Search the staged diff for secrets and captures.**
   - `git diff --staged | Select-String -Pattern '(?i)(authorization|bearer |api[_-]?key|access_token|refresh_token|password|secret|set-cookie|cookie:)'`
   - `git diff --staged --name-only | Select-String '\.har$'` must list nothing outside
     `tests/fixtures/`, and fixtures must be synthetic.
   - Any hit: unstage, fix, start again.
7. **Size.** Over ~200 changed lines (excluding vendored skill files and generated graph files):
   split into a/b commits that each make sense alone.
8. **Commit with the exact format** from CLAUDE.md, written to a file and passed with
   `git commit -F <file>`:
   - header `<type>(<scope>): <imperative summary, ≤72 chars>`;
   - `Chunk: C<n>.<m>`;
   - What / Why / Alternatives / How verified / Notes;
   - a real `Alternatives:` entry whenever a choice was made (what else, why not);
   - under `How verified`, the MCP evidence (server and what it showed) or `MCP: n/a`;
   - the co-author trailer.
9. **Push.** `git push origin <branch>`; confirm with `git log --oneline -3` and
   `git status -sb` that the branch matches its remote.
