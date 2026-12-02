---
name: design-review
description: "Use for every UI subchunk in the api-archaeologist repo."
---

# Design review

1. **Load the design skills**: design-language first (the Stratum rules), then impeccable,
   design-taste-frontend and emil-design-eng. design-taste-frontend targets marketing pages:
   use its craft judgement, not its page rules (docs/design/SKILL_NOTES.md).
2. **Follow `docs/design/` and the handoff** from the Claude Design chunk; they win over
   any skill's defaults.
3. **Line grammar**: solid = observed, dashed = inferred, hatched = withheld, dotted =
   uncertain. Check it is applied wherever evidence is shown and never used decoratively.
4. **Tokens only**: no hard-coded colours, radii, spacing, font sizes or durations.
5. **States**: every interactive element has default, hover, active, focus-visible,
   disabled and loading states.
6. **Keyboard**: every action reachable by keyboard, logical focus order, visible focus.
   Run `/web-design-guidelines <files>` for the accessibility and keyboard rules.
7. **Reduced motion**: every animation has a `prefers-reduced-motion` variant that keeps
   meaning without spatial movement.
8. **Sizes and themes**: check at 1024x640 and a large window, in both themes.
9. **Screenshots**: run `npm run shots` after every UI change and look at the shots yourself
   (`design/shots/harness/`, git-ignored; the small committed set is `docs/screenshots/`).
   The playwright MCP server stays for exploring; the desktop check (mcp-usage skill) for the
   window. Keep one-off shots under `design/shots/`.
10. **Detector** (ADR-0025): once the UI edit is done, run
    `.claude/skills/impeccable/scripts/impeccable detect --json src/ui src/styles src/lab`
    (folders that exist only; never `.`, `tests/`, fixtures or goldens). Triage each finding
    into step 11. An exception goes only through `impeccable hooks ignore-value` with a named
    reason. Never run `impeccable hooks on`, `update` or `doctor`.
11. **Findings by severity before committing**: blocker, major, minor, polish. Fix every
    blocker and major in this subchunk; list the rest in the commit's Notes.
