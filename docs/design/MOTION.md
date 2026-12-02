# Stratum motion

CD1.3 (decision: [ADR-0024](../adr/ADR-0024-stratum-motion-rules.md)).

- **Storyboards:** canvas [Stratum Details and Motion](https://claude.ai/artifact/6eLzQQxDRsjuQxRNGZd6Ph) (private), artboards `D02-motion` in light and dark.
- **Captures:** `design/handoff/cd1-3/D02-motion*.png`.
- This file is the text a builder needs.

## Rules

- **Properties:** animate `transform` and `opacity` only. A wipe is a cover translated inside an `overflow: hidden` box. The hold ring is two half-rings that rotate. An outline grows edge by edge with `scaleX` and `scaleY`.
- **Real events:** every animation is bound to a real event or real data. Import layers move only when the worker reports a phase. Nothing loops to fill time: no shimmer, no spinner, no pulsing.
- **Easing:**
  - ease-out `cubic-bezier(0.23, 1, 0.32, 1)` for anything entering or responding;
  - ease-in-out `cubic-bezier(0.77, 0, 0.175, 1)` for travel;
  - linear only where time itself is shown (the hold ring).
- **Durations:** micro 140 ms, short 180 ms in and 120 ms out, signature 400–560 ms, hold 600 ms.
- **Numbers** are text: they change, they never tween.
- **Skipping:** a sequence longer than 400 ms can be skipped with Esc, a click or any key, which jumps to the end state.

## Storyboards

### 1. Excavation (import)

- **Layers:** the window is covered by four strata: Reading, Parsing, Normalizing and Analysing. When the worker reports a phase complete, its layer lifts away (`translateY(-100%)` and opacity 1→0, 400 ms ease-in-out), uncovering the next.
- **Counters:** they change their text on events only.
- **Progress:** a solid ink fill that `scaleX`es to the reported fraction, 180 ms ease-out per event.
- **Finish:** after analysis ends, the last layer lifts (0–400 ms). The first 8 list rows then settle (400–720 ms) with opacity and a 4 px rise, 240 ms ease-out each, 30 ms apart. The whole finish takes 1,200 ms at most.

### 2. Reconstruction (template)

- **When it plays:** only when the user switches "Group original paths" back on in Evidence. It uses that endpoint's first three original paths by find number, as they arrive in the Safe view-model, already redacted.
- **When it never plays:** during import, or on sample data.
- **Sequence:**
  1. 0–320 ms: the rows converge on the middle row (`translateY`, ease-in-out).
  2. 320–500 ms: the varying segments fade out as `{id}` fades in (opacity, 180 ms ease-out).
  3. 500–1,060 ms: a dashed 1 px frame grows around `{id}`, edge by edge (`scaleX`, then `scaleY`; 560 ms ease-in-out). The 4/3 pattern is uncovered, never stretched.
  4. 1,060–1,200 ms: "3 original paths" fades in.
- **End state:** it matches the header path chain.

### 3. Reveal (SPEC 5.3, A13)

- **Hold:** on pointer down, a ring inside the bar (in place of its hatch swatch, so it cannot be read as a pie) fills over 600 ms, linear. Release early and it drains in 200 ms ease-out; nothing is requested.
- **Wipe:** at 600 ms the worker is asked for the one value. When it arrives, a hatched cover slides off the value (`translateX` 0→100%, 200 ms ease-out).
- **Pending and failed:** if there is no reply after 150 ms, the bar reads "[REDACTED] · fetching". If the request fails, the bar stays hatched and says "Could not reveal this value".
- **Auto-hide:**
  - The time comes from `reveal.autoHideSeconds` (10 s, per the brief). ADR-0008 names the key; the UI chunk adds it to policy.
  - It is shown as text ("hides in 8 s"), updated once a second.
  - It pauses while the value is hovered or focused, and "Keep shown" holds the value until the user leaves the endpoint (WCAG 2.2.1, 2.2.2).
- **Re-hatch:** when the timer ends or the user leaves the endpoint, the cover slides back (160 ms ease-out) and the value is dropped from component state.
- **Changing endpoint mid-hold** cancels at once; nothing is requested.
- **Keyboard and screen readers:** Enter on the focused value opens a one-line confirm, then the same wipe, with no hold.

### 4. Selection (shared element)

- **Trigger:** a pointer click into a new endpoint.
- **Travel:** the row's method and path move to the header slot (FLIP, 260 ms ease-in-out). The mono text crossfades to the serif title between 40% and 60% of the travel (120 ms).
- **Rest of the header:** readouts and tabs fade in with a 4 px rise (180 ms ease-out, from 200 ms).
- **Keyboard:** arrow-key selection swaps the detail instantly.

### 5. Micro-interactions

| Interaction | What moves | Timing | Reduced motion |
|---|---|---|---|
| Button press | `translateY(1px)`, border to ink | 140 ms ease-out, in and out | colour only |
| Tab change | the accent underline slides (`translateX` + `scaleX`); the panel swaps at once | 180 ms ease-out | the underline jumps |
| Tooltip | opacity, scale 0.97→1 from the trigger edge | 400 ms delay, then 125 ms; neighbours instant; exit 80 ms | opacity only |
| Toast | opacity and an 8 px rise, bottom left; pauses on hover, focus and while hidden | 180 ms in, 4 s, 120 ms out | opacity only |
| Copy confirmation | the copy icon crossfades to a check; "Copied" shows for 1.5 s | 140 ms each way | an instant swap |
| Filter toggle | the chip fill changes; the list re-filters at once | chip 140 ms, list 0 ms | the same |
| Sort | rows move to their new places (FLIP); the sort arrow turns | 200 ms ease-in-out, only if 40 or fewer visible rows move | an instant reorder |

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

| Animation | What happens instead |
|---|---|
| Excavation | a 120 ms crossfade between layers; the Explorer appears at once |
| Reconstruction | a 120 ms crossfade, with the frame already drawn |
| Reveal | the ring still fills (it is a timer, not movement); the cover crossfades out in 120 ms |
| Selection | a 120 ms crossfade, with no travel |
| Micro-interactions | see the table above |
