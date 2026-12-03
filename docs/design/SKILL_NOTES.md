# Design and motion skills: usage notes

Installed in C0.2 at project scope (`.claude/skills/`, `.claude/agents/`). Commands below are
written exactly as they must be typed in the installed versions. Pins are in `skills-lock.json`
(skills CLI) and below.

Every vendored skill carries its upstream `LICENSE` (and `NOTICE.md` where upstream has one, or
where the source needs explaining), copied unchanged from the pinned commit in C11.6b; the
impeccable agents point to it from `.claude/agents/NOTICE.md`. web-design-guidelines: its repo
declares MIT in its README without a licence text, so its `LICENSE` is that of the bundled rules
(`vercel-labs/web-interface-guidelines`). Keep these files when updating a skill.

## Inventory

| Skill | Version / commit | Licence | What it does | Scripts or hooks | Network |
|---|---|---|---|---|---|
| impeccable (+5 agents in `.claude/agents/impeccable-*.md`) | 4.12.1; engine 0.1.33 | Apache-2.0 | Design director: plans, builds, critiques, audits and refines UI | `scripts/impeccable(.cmd)` launcher → engine binary in `~/.impeccable/bin/0.1.33/` (checksum verified); design-detector hook **not installed** (`--no-hooks`) | Engine download from GitHub releases if missing; optional: localhost:8400 live helper, Google Fonts fetch, image-generation API, **cloud saving of critique/audit reports**, update check, telemetry ping (turned off) |
| design-taste-frontend | tasteskill 2.5.1 @ `952435f63ace` | MIT (repo) | Prescriptive kit for marketing/landing sites with headless-Chrome checks and a finish gate | ~15 Node scripts (`gate.mjs`, `start.mjs`, `photos.mjs`, `icons.mjs`, `check.mjs`…); frontmatter **Stop hook removed** (kept in `disabled-hooks/`) | Google Fonts (effectively required), picsum/Wikimedia photos, jsDelivr icons, overpass-api maps; not fully offline |
| stageshow | 1.1.1 @ `299140fafd08` | MIT (some bundled icons/artwork under their owners' terms, see its NOTICE.md) | Builds faux/illustrative product UI and cursor walkthrough animations for marketing and docs | `npm install` + `npm run dev` (Vite on 127.0.0.1:5173), `scripts/film.mjs`, `layout.mjs`, `jumps.mjs`, `class-clash.mjs` | `npm install` (125 packages); then offline; headless Chrome against localhost |
| emil-design-eng | @ `cdc447ac47ad` | MIT | Design-engineering philosophy: easing, durations, springs, performance, a11y | none | none |
| animate | @ `cdc447ac47ad` | MIT | Writes motion code after a should-it-animate gate; RECIPES.md | none | none |
| review-animations | @ `cdc447ac47ad` | MIT | Reviews motion code against ten standards; Block/Approve verdict | none | none |
| improve-animations | @ `cdc447ac47ad` | MIT | Audits a codebase's motion, writes prioritised plans under `plans/` | none (runs `git rev-parse`, spawns subagents) | none |
| find-animation-opportunities | @ `cdc447ac47ad` | MIT | Read-only: 5–7 places that should animate, plus rejected candidates | none | none |
| animation-vocabulary | @ `cdc447ac47ad` | MIT | Glossary: loose description → proper motion term | none | none |
| web-design-guidelines (extra) | 1.1.0 @ `5a37a6329fba`; rules SHA-256 `d246b026…0234` | MIT | Reviews UI code against Vercel's Web Interface Guidelines (a11y, focus, forms, keyboard, tabular numbers) | none | none (rules bundled) |

## Impeccable

Typed in the chat. `/impeccable` alone shows a context-aware menu and runs nothing.

```text
/impeccable
/impeccable shape [feature]
/impeccable init                  (alias: teach)
/impeccable document              (/impeccable document --seed)
/impeccable extract [target]
/impeccable critique [target]
/impeccable audit [target]
/impeccable polish [target]
/impeccable bolder [target]
/impeccable quieter [target]
/impeccable distill [target]
/impeccable harden [target]
/impeccable onboard [target]
/impeccable animate [target]
/impeccable colorize [target]
/impeccable typeset [target]
/impeccable layout [target]
/impeccable delight [target]
/impeccable overdrive [target]
/impeccable clarify [target]
/impeccable adapt [target]
/impeccable optimize [target]
/impeccable live
/impeccable generate [n] [action] [element]
/impeccable craft [feature]       (deprecated alias for ordinary new work)
/impeccable hooks <on|off|status|ignore-rule|ignore-file|ignore-value|reset>
/impeccable doctor
/impeccable foundations [<id>]
```

Shortcut pinning (shell): `.claude/skills/impeccable/scripts/impeccable pin <pin|unpin> <command>`.

Cautions for this project:
- Do not run `/impeccable hooks on` before C8.1: it writes hook entries into Claude settings.
- `doctor` is told to apply `auto` fixes without asking; run it only on purpose.
- Critique/audit report saving can upload to an Impeccable account; keep it off (`REPORTS OFF`).
  HAR content must never be included (SPEC §5).
- `live` injects a script into the dev page and talks to a localhost helper; never in release builds.

## design-taste-frontend (taste skill)

No slash commands; it triggers on building or reviewing landing/company/shop/SaaS/game sites.
It is aimed at marketing pages (one section per screen, ~900-word copy cap, product UI only as
mock fragments), so it does not fit API Archaeologist's dense product UI. Use it only for a
future landing page or README visuals, if ever.

Settings (HTML attributes / tokens), defaults where the skill states one:

```text
page kind            software | gaming | tech | product | service | place
                     (<html data-type>, <meta name="page-type">, <meta name="site-kind">)
data-radius          sharp | soft | round            default: soft
data-buttons         solid | pill | tonal | arrow | block
data-motion          live | off
data-ground          sand | sky | sage | painting    (tech pages only)
data-mark            wordmark | initial | arc | ring | stack | dots | petal | leaf
data-page-mode       short
data-enter
--h                  1 | 2                            (section height token)
gate                 --rounds 3 (default), at most 5 waivers
env                  TASTE_SKILL_TMP, TASTE_SKILL_RECENT, TASTE_SKILL_ICON_CACHE, CHROME_PATH / CHROME
```

Gate entry: `node .claude/skills/design-taste-frontend/scripts/gate.mjs --start index.html --kind <kind> --category <c> --primary <p>`.

Its Stop hook was removed from the SKILL.md frontmatter in C0.2; the verbatim block is in
`docs/design/disabled-hooks/design-taste-frontend.stop-hook.yaml` for C8.1.

## Stageshow

Entry: `/stageshow` (no documented arguments), or describe a faux UI / product-demo animation.
Preview: `npm install` then `npm run dev` inside `.claude/skills/stageshow/` (writes
`node_modules/` into the skill folder). Film/check: `node scripts/film.mjs "<url>" [--still] [--gate] [--out shots/x.png]`.
Useful only for marketing/docs illustrations of the app, not for building or testing the real UI.

## Emil Kowalski skills

| Skill | Typed as | Invocation |
|---|---|---|
| review-animations | `/review-animations` | **Only when invoked by name** (`disable-model-invocation: true`) |
| emil-design-eng | `/emil-design-eng` | Model may also load it automatically |
| animate | `/animate` | Model may also load it automatically |
| improve-animations | `/improve-animations [quick\|deep\|<category>\|plan <description>\|execute <plan>\|reconcile]` | Model may also load it automatically |
| find-animation-opportunities | `/find-animation-opportunities` | Model may also load it automatically |
| animation-vocabulary | `/animation-vocabulary` | Model may also load it automatically |

Notes: several files link to `choreograph` and `pick-ui-library`, which are not installed; those
links are dead. Invoked with no question, each skill replies with a fixed greeting.

## web-design-guidelines (extra)

Typed as `/web-design-guidelines <file-or-pattern>`; also auto-loads on "review my UI", "check
accessibility". Rules not applicable here: CDN `preconnect`, URL-reflects-state/deep links (desktop
app, no router URLs), hydration rules, mobile touch and safe-area rules.

## Extra skills considered

| Candidate | Link | Licence | Last commit | Adds | Decision |
|---|---|---|---|---|---|
| web-design-guidelines | https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines | MIT | 2026-11-09 | Keyboard, focus, form, a11y and numeric-column rules for review; nothing else we have checks these | **Installed**: maintained (repo pushed 2026-11-20), MIT, >2 weeks old, works offline (rules bundled, hash pinned) |
| minimalist-skill (taste-skill-classics) | https://github.com/Leonxlnx/taste-skill-classics/tree/main/skills/minimalist-skill | MIT | 2026-10-19 | "Editorial product UI": warm monochrome, flat bento grids | **Skipped**: a frozen archive of opt-in styles (single push, not maintained), marketing/editorial look rather than dense keyboard-first UI, overlaps the taste skill |
