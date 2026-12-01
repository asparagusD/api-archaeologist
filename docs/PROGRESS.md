# Progress

Tick an item in the same commit that completes it (atomic-commit skill). Planned hours are set
when a chunk starts; if actual time runs more than 50% over, cut from the safe-to-cut list in
CLAUDE.md and record the cut under the chunk.

## C0 foundation

Time: planned 1.5 h / actual ≈ 0.9 h measured (first commit 15:26 to close 16:18, 2026-12-01,
UTC+6); spec drafting and C0 planning before the first commit were not timestamped, and the
measured span includes waits on the owner for repo visibility, push permission and the restart.

Commit-message errata (pushed history is not rewritten):

- `a00d883` (C0.2): notes are under "Notes (versions):" instead of "Notes:".
- `11aae8d` (C0.4 fix): no "Alternatives:" or "Notes:" sections. Alternative considered:
  setting Playwright MCP `--output-dir` outside the repo; rejected because ignoring the
  default folder keeps the `.mcp.json` command as documented.
- `eefd553` (C0.3, 82 chars) and `2773f2b` (C0.7a, 74 chars): headers exceed 72 characters;
  both are the headers given verbatim in the briefs.

- [x] C0.1 environment + repo
- [x] C0.2 design skills
- [x] C0.3 MCP servers + reviewer
- [x] C0.4 repo graph
- [x] C0.5 CLAUDE.md + workflow skills
- [x] C0.6 decision-record skill
- [x] C0.7 guardrails + logs

## C1 system design

Time: planned 4 h / actual —
Gate: G0

- [x] C1.1 architecture + spec amendments
- [x] C1.2 data model + policy
- [ ] C1.3 threat model
- [ ] C1.4 decisions D1–D8 and ADRs
- [ ] C1.5 test strategy
- [ ] C1.G gate G0

## CD1 Claude Design

Time: planned — / actual —

- [ ] CD1.0 references
- [ ] CD1.1 directions and choice
- [ ] CD1.2 full system
- [ ] CD1.3 craft and motion
- [ ] CD1.4 critique
- [ ] CD1.5 handoff summary

## C2 scaffold

Time: planned — / actual —

- [ ] C2.1 Tauri scaffold
- [ ] C2.2 security baseline
- [ ] C2.3 verify gate
- [ ] C2.4 worker skeleton + platform port
- [ ] C2.5 CLI + fixture builder
- [ ] C2.6 CI
- [ ] C2.7 desktop MCP bridge (development profile only)

## C3 HAR ingest

Time: planned — / actual —
Gate: G1

- [ ] C3.1 model types
- [ ] C3.2 read + limits
- [ ] C3.3 normalize entries
- [ ] C3.4 evidence store + sessions
- [ ] C3.5 plain import screen
- [ ] C3.G gate G1

## C4 endpoints

Time: planned — / actual —
Gate: G2

- [ ] C4.1 URL + origin
- [ ] C4.2 traffic classes
- [ ] C4.3 segment patterns
- [ ] C4.4 sibling evidence + naming
- [ ] C4.5 grouping
- [ ] C4.G gate G2

## C5 params + redaction

Time: planned — / actual —
Gate: G3

- [ ] C5.1 scalar types
- [ ] C5.2 parameters
- [ ] C5.3 name rules
- [ ] C5.4 value patterns + traversal
- [ ] C5.5 Safe view-models + reveal
- [ ] C5.6 canary harness
- [ ] C5.G gate G3

## C6 schemas

Time: planned — / actual —
Gate: G4

- [ ] C6.1 body classification
- [ ] C6.2 summary merge
- [ ] C6.3 emit schema
- [ ] C6.4 per-endpoint wiring
- [ ] C6.G gate G4

## C7 exports

Time: planned — / actual —
Gate: G5

- [ ] C7.1 OpenAPI builder
- [ ] C7.2 JSON + YAML + validation
- [ ] C7.3 Markdown
- [ ] C7.4 export port + options
- [ ] C7.5 golden tests
- [ ] C7.G gate G5

## C8 design system

Time: planned — / actual —

- [ ] C8.1 references + context
- [ ] C8.2 tokens + fonts
- [ ] C8.3 line grammar + primitives
- [ ] C8.4 motion language
- [ ] C8.5 shell + title bar
- [ ] C8.6 design-language skill + screenshots
- [ ] C8.7 critique 1

## C9 explorer

Time: planned — / actual —

- [ ] C9.1 store + client
- [ ] C9.2 import experience
- [ ] C9.3 sidebar
- [ ] C9.4 overview
- [ ] C9.5 parameters + headers
- [ ] C9.6 bodies + schemas
- [ ] C9.7 evidence + reveal
- [ ] C9.8 export dialog
- [ ] C9.9 states

## C10 motion and craft

Time: planned — / actual —
Gate: G6

- [ ] C10.1 motion plan
- [ ] C10.2 excavation
- [ ] C10.3 reconstruction
- [ ] C10.4 micro-interactions
- [ ] C10.5 Stageshow demos
- [ ] C10.6 motion review
- [ ] C10.7 critique 2 + polish
- [ ] C10.G gate G6

## C11 release

Time: planned — / actual —
Gate: G7

- [ ] C11.1 accessibility
- [ ] C11.2 performance
- [ ] C11.3 security review
- [ ] C11.4 graph + docs audit
- [ ] C11.5 README
- [ ] C11.6 installer
- [ ] C11.G gate G7
- [ ] C11.7 release

## Decisions

Status of every item: to be decided in C1.4 (decision-record skill, ADR per decision).

| ID | Decision | Starting position |
|---|---|---|
| D1 | Target platform | Windows 10/11 x64 first |
| D2 | Where the analysis engine runs | In a Web Worker, pure TypeScript |
| D3 | How a HAR file is read | Web File API |
| D4 | How exports are written | Tauri save dialog |
| D5 | Fonts and assets | Bundled locally |
| D6 | Repository | Private GitHub repo `api-archaeologist` |
| D7 | UI primitives | Headless accessible primitives styled from our own tokens |
| D8 | YAML library for `openapi.yaml` | None chosen yet; a maintained library (SPEC §3) |

D1–D7 are the starting positions given in the C0 brief; their numbering and D8 were assigned in
C0.7 and may be renumbered in C1.4.

## Cuts

None yet.
