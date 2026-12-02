# Stratum motion

CD1.3 (decision: [ADR-0024](../adr/ADR-0024-stratum-motion-rules.md)).

- **Storyboards:** canvas [Stratum Details and Motion](https://claude.ai/artifact/6eLzQQxDRsjuQxRNGZd6Ph) (private), artboards `D02-motion` in light and dark.
- **Captures:** `design/handoff/cd1-3/D02-motion*.png`.
- This file is the text a builder needs.
- What C10 builds, and where it departs from these storyboards (selection travel and sort FLIPs
  refused there, then added by ADR-0035; switch thumb added): [MOTION_PLAN.md](MOTION_PLAN.md), ADR-0033.

## Tokens

Defined in `src/styles/tokens.css` and mirrored in `src/motion/tokens.ts`
(`tests/config/motion.test.ts` keeps them equal). Durations are the storyboards'; curves are the
Emil Kowalski tables'. There are no spring tokens: no storyboard has a drag, gesture or spring
(ADR-0029).

| Token | Value | Purpose | Reduced motion |
|---|---|---|---|
| `--ease-out` | `cubic-bezier(0.23, 1, 0.32, 1)` | entering, responding | used by the crossfade |
| `--ease-in-out` | `cubic-bezier(0.77, 0, 0.175, 1)` | travel on screen | not used |
| `--ease-time` | `linear` | only where time is shown (hold ring) | kept |
| `--dur-press` | 140 ms | press, chip fill, copy check, in and out | kept (opacity only) |
| `--dur-tooltip-in` / `-out` | 125 / 80 ms | tooltip | kept (opacity only) |
| `--dur-enter` / `--dur-exit` | 180 / 120 ms | popover, dialog, toast | kept (opacity only) |
| `--dur-fill` | 180 ms | progress fill per worker event (C10.2) | 0: the fill jumps |
| `--dur-slide` | 180 ms | tab underline | 0: it jumps |
| `--dur-reorder` | 200 ms | sort FLIP, 40 rows or fewer | 0: instant reorder |
| `--dur-drain` | 200 ms | hold released early | kept |
| `--dur-wipe` / `--dur-rehatch` | 200 / 160 ms | reveal cover off / back | 120 ms crossfade |
| `--dur-settle` | 240 ms | one row settling after import | 0: Explorer appears at once |
| `--dur-travel` | 260 ms | selection, row to header | 120 ms crossfade, no travel |
| `--dur-lift` | 400 ms | one import stratum lifting | 120 ms crossfade |
| `--dur-outline` | 150 ms | one stroke of the reconstruction frame (two strokes; ADR-0034) | not used: the block fades in |
| `--dur-hold` | 600 ms | press-and-hold reveal | kept: it is a timer |
| `--dur-crossfade` | 120 ms | every reduced replacement | — |
| `--stagger-row` | 30 ms | between settling rows | — |
| `--rise`, `--toast-rise` | 4 px, 8 px | entering content rises | 0 |
| `--lift` | −100 % | an import stratum lifts by its own height (C10.2) | 0 %: crossfade only |
| `--press-travel` | 1 px | button press | 0: colour only |
| `--scale-enter` | 0.97 | tooltip, never from 0 | 1 |

Budgets: a micro-interaction stays at or under about 200 ms; one signature animation under
about 700 ms. Longer storyboards (excavation finish, reconstruction) are sequences of
animations inside those budgets, and are skippable.

## Rules

- **Properties:** animate `transform` and `opacity` only. A wipe is a cover translated inside an `overflow: hidden` box. The hold ring is two half-rings that rotate. An outline grows edge by edge with `scaleX` and `scaleY`. A colour change (press border to ink, chip fill) fades an ink layer's opacity; colours themselves never tween.
- **Real events:** every animation is bound to a real event or real data, and ends in the state the DOM already shows (the last frame is the resting style). Import layers move only when the worker reports a phase. Nothing loops to fill time: no shimmer, no spinner, no pulsing.
- **Timers, not animations, drive state:** no request or state change waits on an animation's `finished`. The reveal request starts from its own cancellable 600 ms timer that pointer up and an endpoint change clear; the ring only shows that timer.
- **Not for the keyboard or high-frequency actions:** arrow keys, shortcuts, typing and anything done many times a minute change state at once (`play(..., { input: "keyboard" })` plays nothing). See "Not animated".
- **Hover** motion only inside `@media (hover: hover) and (pointer: fine)`.
- **Interruptible:** a new animation on an element cancels the old one and starts from its current computed value; CSS state changes use transitions, never keyframes.
- **Easing:**
  - ease-out `cubic-bezier(0.23, 1, 0.32, 1)` for anything entering or responding;
  - ease-in-out `cubic-bezier(0.77, 0, 0.175, 1)` for travel;
  - linear only where time itself is shown (the hold ring);
  - never ease-in.
- **Numbers** are text: they change, they never tween.
- **Skipping:** a sequence longer than 400 ms can be skipped with Esc, a click or any key, which jumps to the end state (`skippable`).
- **Checked by** `tests/config/motion.test.ts` (tokens, properties, curves, hover gating, only `src/motion` calls `element.animate`).

## Tooling (ADR-0029)

No animation library. CSS transitions for state the markup holds (press, tab underline, Base UI
`data-starting-style` / `data-ending-style`); the Web Animations API through `src/motion`:

- `play(el, frames, options)`: the one way script animates; tokens by name, keyboard and reduced
  motion handled, interrupts from the current value.
- `usePresence(open, ref, spec)`: keeps an element mounted until its exit ends (`RISE` is the
  storyboard default: opacity and a 4 px rise, 180 ms in, 120 ms out).
- `measure` + `flip(el, first)`: shared element, translate only (text never scales);
  `flipRows` for sort, instant above 40 rows.
- `skippable(animations)`: the skip rule.
- `useReducedMotion()` / `prefersReducedMotion()`: the one switch.

The lab's Motion page (`/lab.html#motion`) plays every token on a square, with a reduced-motion
preview toggle.

## Storyboards

### 1. Excavation (import)

- **Layers:** the window is covered by four strata: Reading, Parsing, Normalizing and Analysing. When the worker reports a phase complete, its layer lifts away (`translateY(-100%)` and opacity 1→0, 400 ms ease-in-out), uncovering the next.
- **Counters:** they change their text on events only.
- **Progress:** a solid ink fill that `scaleX`es to the reported fraction, 180 ms ease-out per event.
- **Finish:** after analysis ends, the last layer lifts (0–400 ms). The first 8 list rows then settle (400–720 ms) with opacity and a 4 px rise, 240 ms ease-out each, 30 ms apart. The whole finish takes 1,200 ms at most.
- **Easing (C10.6g, review-animations):** the lifts and the finish cover use `--ease-out`, not ease-in-out: a lift is an exit answering the worker's event, so it starts moving at once.
- **As built (C10.2):** each phase row is a stratum whose cover (live count, fill) lifts on `data-state="done"` and uncovers the phase's record; covers never queue. The last layer is the import view as last shown, laid over the whole body (sidebar and detail) so nothing reflows; clicks pass through it. The finish is 850 ms on a timer and ends on any key or click; with no phase ever on screen there is no cover, only the rows settle. Labels stay the worker's phases (Grouping, not Analysing).

### 2. Reconstruction (template)

- **When it plays:** only when the user switches "Group original paths" back on in Evidence. It uses that endpoint's first three original paths by find number, as they arrive in the Safe view-model, already redacted.
- **When it never plays:** during import, or on sample data.
- **Sequence:**
  1. 0–320 ms: the rows converge on the middle row (`translateY`, ease-in-out).
  2. 320–500 ms: the varying segments fade out as `{id}` fades in (opacity, 180 ms ease-out).
  3. 500–1,060 ms: a dashed 1 px frame grows around `{id}`, edge by edge (`scaleX`, then `scaleY`; 560 ms ease-in-out). The 4/3 pattern is uncovered, never stretched.
  4. 1,060–1,200 ms: "3 original paths" fades in.
- **End state:** it matches the header path chain.
- **As built (C10.3, ADR-0034, supersedes the trigger above):** it plays in the Overview the first time an endpoint whose template has a parameter is opened in a session (click, Enter or Space; arrow keys only move the cursor). Up to three Safe paths whose segments line up with the template, lowest find number first, stand stacked and slide together (260 ms); the rows that land hand their equal segments over (120 ms); the varying segments crossfade into the parameter names (180 ms from 140 ms); the frame, drawn at the template claim's level, is uncovered in two strokes from its top-left corner (150 ms each, from 320 ms); the count with its level and k of n fades in (140 ms, ending at 620 ms). No Evidence switch is built. Reduced motion: the resting block fades in once in 120 ms.

### 3. Reveal (SPEC 5.3, A13)

- **Hold:** on pointer down, a ring inside the bar (in place of its hatch swatch, so it cannot be read as a pie) fills over 600 ms, linear. Release early and it drains in 200 ms ease-out; nothing is requested.
- **Wipe:** at 600 ms the worker is asked for the one value. When it arrives, a hatched cover slides off the value (`translateX` 0→100%, 200 ms ease-out).
- **Pending and failed:** if there is no reply after 150 ms, the bar reads "[REDACTED] · fetching". If the request fails, the bar stays hatched and says "Could not reveal this value".
- **Auto-hide:**
  - The time comes from `reveal.autoHideSeconds` (10 s, per the brief). ADR-0008 names the key; the UI chunk adds it to policy.
  - It is shown as text ("hides in 8 s"), updated once a second.
  - It pauses while the value is hovered or focused, and "Keep shown" holds the value until the user leaves the endpoint (WCAG 2.2.1, 2.2.2).
- **Re-hatch:** when the timer ends or the user leaves the endpoint, the cover slides back (160 ms ease-out) and the value is dropped from component state.
- **As built (C10.4d):** the wipe plays when the value arrives, for the pointer hold and for Enter and confirm alike. The re-hatch is not animated: on Hide, the timer, or leaving, the value leaves the DOM at once, so a secret is never kept on screen for an animation (privacy over the storyboard).
- **Changing endpoint mid-hold** cancels at once; nothing is requested.
- **Keyboard and screen readers:** Enter on the focused value opens a one-line confirm, then the same wipe, with no hold.

### 4. Selection (shared element)

- **Trigger:** a pointer click into a new endpoint.
- **Travel:** the row's method and path move to the header slot (FLIP, 260 ms ease-in-out). The mono text crossfades to the serif title between 40% and 60% of the travel (120 ms).
- **Rest of the header:** readouts and tabs fade in with a 4 px rise (180 ms ease-out, from 200 ms).
- **Keyboard:** arrow-key selection swaps the detail instantly.
- **As built (C10.4b, ADR-0035):** a click or Enter in the list (never arrows, Space, search or the section drawing) plays it: a mono copy of the row travels to the title (translate only, 260 ms ease-in-out) and hands over to the serif title from 40% (120 ms each way). The header's readouts and tabs do not rise: a first opening's reconstruction is the only other motion. The title stays in the DOM.

### 5. Micro-interactions

| Interaction | What moves | Timing | Reduced motion |
|---|---|---|---|
| Button press | `translateY(1px)`, border to ink | 140 ms ease-out, in and out | colour only |
| Switch thumb (C10.4a) | the thumb slides (`translateX`); the track's ink fill fades as a layer | 180 ms (`--dur-slide`) ease-out; fill 140 ms | the thumb jumps; the fill fades |
| Checkbox, segmented (C10.4a) | the ink fill is a layer whose opacity fades; the check mark fades in | 140 ms ease-out | the same (opacity only) |
| Button loading (C10.4a) | the label dims and the reserved slot's block fades in; the width never changes | 140 ms ease-out, on the event | the same |
| Tab change | the accent underline (Base UI `Tabs.Indicator`, 1 px scaled to the tab) slides on `translateX` + `scaleX`; the panel swaps at once; only after the user changed the tab with the pointer (C10.4b) | 180 ms ease-out | the underline jumps |
| Tooltip | opacity, scale 0.97→1 from the trigger edge | 400 ms delay, then 125 ms; neighbours instant; exit 80 ms | opacity only |
| Toast | opacity and an 8 px rise, bottom left; pauses on hover, focus and while hidden | 180 ms in, 4 s, 120 ms out | opacity only |
| Toast stack (C10.4c) | toasts are stacked by Base UI's `--toast-offset-y` and `--toast-index` on `transform`, so when one leaves the others slide into place | 180 ms ease-out | opacity only (the stack moves at once) |
| Popover, dialog, scrim (C10.4c) | opacity and a 4 px rise for the dialog (hung from a fixed top since C10.6d); the Key popover grows from its trigger on `--scale-enter` with Base UI's `--transform-origin` (C10.6f); the Key popover and the Export dialog animate only for pointer input, so Ctrl L, Ctrl E and Escape are instant | 180 ms in, 120 ms out, ease-out | opacity only |
| Copy confirmation | the copy icon crossfades to a check; "Copied" shows for 1.5 s | 140 ms each way | an instant swap |
| Filter toggle | the chip fill (an opacity layer) changes; the list re-filters at once; pointer only (C10.4d) | chip 140 ms, list 0 ms | the same |
| Sort | sidebar list: rows and origin headers drawn in both orders move to their new places (FLIP, rects measured), pointer only (C10.4d, ADR-0035); tables: the rows reorder at once and one chevron turns (`--dur-slide`) | 200 ms ease-in-out, only if 40 or fewer drawn rows move | an instant reorder; the arrow flips |

### 6. Empty-state demo: saving a HAR (C10.5a, ADR-0036)

- **Where:** the framed slot beside the three written steps on the empty screen. The steps carry
  the meaning; the demo is decorative (`aria-hidden`), with a Pause button beside the heading.
- **Scene:** a generic browser (URL `example.test`, synthetic) with DevTools docked right on the
  Network panel; our drop area straddles the browser's left edge over page filler. Real words:
  Network, two request names, the menu's "Import HAR…" and "Export HAR…", the file
  `example.test.har`, "Drop a .har file here". The menu is generic: Chrome and Edge label it
  "Export HAR (sanitized)…", Firefox "Save All as HAR" (checked 2026-12-03 in the Chromium
  DevTools source and Firefox's netmonitor strings).
- **Loop, about 10 s** (holds are `DEMO_STEPS` in `src/ui/import/demo/timeline.ts`):
  1. rest 0.8 s; the cursor travels to the export button (`--dur-demo-travel`, ease-in-out);
  2. press (`--dur-press`); the menu enters (`--dur-enter`); the cursor moves to "Export HAR…",
     which highlights at once (colours never tween);
  3. click: the menu leaves (`--dur-exit`), the browser's download list enters with the file;
  4. the cursor takes the file and carries it onto the drop area (`--dur-demo-carry`,
     ease-in-out); the drop area lights as the app's drop-over does (accent edge and wash, no
     tween);
  5. drop: the carried file fades into the drop area, which shows the name and a solid fill
     (`--dur-demo-fill`, ease-out); the payoff holds 2 s;
  6. reset with a seen cause: the opened file leaves the drop area (`--dur-exit`) and the cursor
     travels back to rest.
- **Stops:** the live demo is mounted only while the window is visible and the slot is on
  screen; leaving unmounts it (the still stays), returning starts the loop from step 1. Pause
  holds the current frame; Play resumes from it.
- **Poster and still:** the menu open with "Export HAR…" highlighted under the cursor. It is the
  reduced-motion frame, the frame while the live code loads, and the frame when hidden.
- **Transform and opacity only;** the live code is a lazy chunk, so the import path never
  waits on it.

## Not animated

- arrow, Home, End and Page keys in lists, tables and trees;
- typing, and search results;
- row hover;
- the keyboard toggles Ctrl L, Ctrl K and the theme switch;
- focus rings;
- scrolling and resizing;
- numbers;
- anything done hundreds of times a day.

## Reduced motion (`prefers-reduced-motion: reduce`)

One CSS rule at the end of `tokens.css` zeroes the distances and the pure-movement durations; one hook, `useReducedMotion`, tells script. `data-motion="reduce"` on the root previews it (lab only).

| Animation | What happens instead |
|---|---|
| Excavation | a 120 ms crossfade between layers; the Explorer appears at once |
| Reconstruction | the resting block fades in once in 120 ms, frame already drawn, nothing moves |
| Empty-state demo | the still frame only; the live code is never loaded |
| Reveal | the ring still fills (it is a timer, not movement); the cover crossfades out in 120 ms |
| Selection | a 120 ms crossfade, with no travel |
| Micro-interactions | see the table above |
