# Motion plan (C10)

C10.1. What moves in the product, what never does, and which subchunk builds it. Decision:
[ADR-0033](../adr/ADR-0033-motion-plan.md). Values and rules are
[MOTION.md](MOTION.md)'s; this page says where they apply. Where it departs from a handoff
storyboard it says so (†).

## Method

- find-animation-opportunities swept `src/ui/` (conditional renders, `aria-expanded` folds,
  press states, overlays, list renders, empty and first-run states) with the gate: frequency,
  purpose, speed, function. Each candidate was then put beside the handoff storyboards
  (`design/HANDOFF_SUMMARY.md`, D02) and MOTION.md.
- Today the product animates one thing, the reveal hold ring (`src/ui/reveal/reveal.css`).
  Button press moves 1 px with no transition (`src/ui/primitives/controls.css:33`), the switch
  thumb jumps (`controls.css:313`), and the `src/motion` helpers run only in the lab.
- Facts checked with context7 (Base UI 1.9.0): `Tabs.Indicator` exposes `--active-tab-left`
  and `--active-tab-width`; `Tooltip.Popup` and `Popover.Popup` carry `data-starting-style`,
  `data-ending-style` and `data-instant` (tooltip: `delay`, `dismiss`, `focus`).
- Not checked yet: whether WebView2 resolves `calc(var(--active-tab-width) / 1px)` to a number
  for `scaleX` (C10.4a checks it, or the indicator keeps its width and only translates).

## Pointer, not keyboard

CSS transitions cannot see what caused a state change, so the root carries
`data-input="pointer" | "keyboard"`, set by one capture-phase window listener from the latest
`pointerdown` or `keydown`, written only when it changes. Each input-driven micro-transition
is written under `:root[data-input="pointer"]`; with the keyboard the same change happens at
once. `play()` already takes `{ input }`. Hover motion also needs
`(hover: hover) and (pointer: fine)`.

Exempt from the gate, because no keystroke starts them: motion driven by an event (import
layers, the progress fill, the toast after an export started with Ctrl E) and the reveal wipe,
which storyboard 3 plays after the keyboard's Enter and confirm too. Enter on a list row is exempt too: it opens the endpoint, and the selection travel plays for it (ADR-0035).

## The plan

Frequency is per working session (one capture explored for about an hour).

| Element | Trigger | Job | How often | Animate? | Tokens | Interruption | Reduced motion | Chunk |
|---|---|---|---|---|---|---|---|---|
| Excavation layers | worker reports a phase complete | explanation: what the app is doing, in real order | once per import | yes | `--dur-lift`, `--ease-out` (C10.6g; was ease-in-out) | never queued: a phase that ends while a lift plays removes the finished layers under it at once, so only the topmost lift is still moving and the Explorer never waits on finished work; Cancel or a failure replaces the view at once | 120 ms crossfade | C10.2a |
| Import progress fill | worker progress event | state indication | per import, many events | yes | `--dur-enter`, `--ease-out`, `scaleX` | a CSS transition retargets from the current scale | the fill jumps; the percentage is the record | C10.2a |
| Excavation finish | analysis done | continuity: the strata give way to the list | once per import | yes | `--dur-lift`, then `--dur-settle` + `--stagger-row` (first 8 rows), `--rise` | Esc, a click or any key jumps to the end (`skippable`); plays once per capture | Explorer at once | C10.2b |
| Reconstruction † (ADR-0034) | first opening of an endpoint with a parameter in a session: click, Enter or Space, never arrow keys | explanation: the real paths the template groups, ending with every original path still listed below (constraint 6) | once per endpoint | yes (safe-to-cut 2), only with two or more paths that line up | `--dur-travel`, `--dur-exit`, `--dur-enter`, `--dur-outline` × 2, `--dur-press`; 620 ms | any key or click ends it and still does its job; leaving the tab or endpoint cancels it (it plays again next time) | the resting block fades in once in 120 ms | C10.3 |
| Reveal cover † | the value arrives (pointer hold or Enter and confirm) | state indication: withheld becomes shown | rare, deliberate | the wipe only: hiding is instant, so the value leaves the DOM at once (privacy over the storyboard's re-hatch) | `--dur-wipe`, `--ease-out`, `translateX` | a new endpoint unmounts it | the cover fades in 120 ms | C10.4d |
| Button press | pointer press | feedback | tens | yes | `--dur-press`, `--ease-out`, `--press-travel` | transition retargets | colour only | C10.4a |
| Chip and toggle fill (methods, traffic class, segmented) | pointer click | feedback | tens | yes | `--dur-press`, ink layer opacity | transition retargets | the same (opacity) | C10.4a |
| Switch thumb † | pointer click | preventing a jump; not storyboarded (sweep addition, in MOTION.md since C10.4a) | rare | yes | `--dur-slide`, `--ease-out`, `translateX` (C10.4a: a slide, so reduced motion jumps) | transition retargets | the thumb jumps | C10.4a |
| Tab underline | pointer click on a tab | spatial consistency | tens | yes | `--dur-slide`, `--ease-out`, `Tabs.Indicator` | transition retargets | jumps | C10.4a |
| Selection travel † (ADR-0035, storyboard 4) | a click or Enter selects a list row (never arrows, Space, search or the section drawing) | spatial consistency: the row becomes the header | tens | yes | `--dur-travel` translate, `--dur-crossfade` handover from 40%; no header rise | a new selection cancels it; the copy goes on a timer | the title fades in over 120 ms | C10.4b |
| Copy confirmation | Copy JSON Schema | feedback | occasional | yes | `--dur-press` each way; "Copied" 1.5 s | a second copy restarts the 1.5 s | instant swap | C10.4a |
| Tooltip | 400 ms hover | preventing a jarring pop | occasional | yes | `--dur-tooltip-in`/`-out`, `--scale-enter`, origin at the trigger | Base UI transitions retarget; `data-instant` (focus, neighbour) shows at once | opacity only | C10.4b |
| Key popover, Export dialog, scrim | pointer on Key or Export | spatial: it came from the trigger | occasional | yes | `--dur-enter`/`--dur-exit`, `--rise` | close during enter reverses from the current value | opacity only | C10.4b |
| Same, from Ctrl L or Ctrl E | keyboard | — | tens | no | — | — | — | — |
| Toast | export finished | state indication | rare | yes | `--dur-enter`/`--dur-exit`, `--toast-rise` | dismiss during enter reverses | opacity only | C10.4b |
| Sidebar sort † (ADR-0035) | the sort select changed with the pointer | spatial consistency | occasional | yes, rows and origin headers drawn in both orders, only when 40 or fewer move | `--dur-reorder`, `--ease-in-out`, `flipRows`, positions from `getBoundingClientRect` | a new sort starts from current positions | instant reorder | C10.4d |
| Parameters and Headers sort † | pointer click on a column header | state indication: one chevron turns; the rows reorder at once | occasional | the arrow only | `--dur-slide` (reduced motion: it flips), `--ease-out`, `rotate` | transition retargets | the arrow flips at once | C10.4d |
| Empty-state demo † (ADR-0036) | empty screen shown | explanation: how to save a HAR | once per empty screen | yes, a loop of about 10 s with Pause (holds) and Play; storyboard 6 in MOTION.md | `--dur-demo-travel`, `--dur-demo-carry` (ease-in-out), `--dur-demo-fill`, `--dur-enter`, `--dur-exit`, `--dur-press`; holds in `DEMO_STEPS` | Pause holds; hidden or off screen unmounts it | the still frame; the text steps carry it | C10.5a |
| README demo | — (outside the product) | explanation | — | yes (safe-to-cut 1) | the product's own, filmed | — | — | C10.5b |

## We will not animate

| Element | Why not |
|---|---|
| Row FLIP when a table is sorted † (storyboard 5, sort) | Parameters and Headers group their rows (browser-set fold, A21) and sort stably inside groups, so a FLIP needs keyed measurement per group: the most code here for the least value. MOTION.md already allows an instant reorder; the arrow carries the change. |
| Arrow, Home, End, Page keys; Alt+number; Ctrl K, Ctrl L, Ctrl E | Keyboard, hundreds of times a day. |
| Typing, search and filter results | High frequency; results must be current, not arriving. |
| Row hover, focus rings | High frequency; the colour change is the feedback. |
| Drop-over ring and wash | Colours never tween; feedback during a drag must be immediate. |
| Value expansion, schema tree folds, Show all / Show fewer, browser-header fold | A height change is layout; transform and opacity only. |
| Tab panels, Evidence Jump to №, selected stratum | Content the user is reading; scrolling never animates. |
| Key strip hide, theme switch, sidebar resize, window buttons | Keyboard toggles, resizing and chrome colour. |
| Numbers: counts, k of n, "hides in N s", status line, percentages | Numbers are text; they change, never tween. |
| Export per-file outcomes, import failure and stopped screens, banners, diagnostics panel | Results and errors are read, not watched; they appear at once. |
| Anything looping: shimmer, spinner, pulse, the 12 s schematic (the empty-state demo excepted, ADR-0036) | Nothing moves without a real event. |

## Budgets and checks

- Micro ≤ about 200 ms; one signature animation ≤ about 700 ms; sequences ≤ 1,200 ms and
  skippable. Transform and opacity only.
- Every animation: a chrome-devtools trace with 2,000 endpoints loaded (no frame over 50 ms
  caused by animation), a playwright interruption check and a reduced-motion check.
- Gate G6 wording (TEST_STRATEGY): with reduced motion, no transform animation and no opacity
  animation longer than `--dur-crossfade` (MOTION.md keeps the 120 ms crossfades).
