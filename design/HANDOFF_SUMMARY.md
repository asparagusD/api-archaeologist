# Stratum handoff summary

CD1.5. What C8, C9 and C10 build from. Values come from the design; where the design is
silent this file says **not specified** and names the assumption the build will make.
Product behaviour still follows `docs/SPEC.md` and `docs/SPEC_AMENDMENTS.md`.

## Where everything is

| What | Where |
|---|---|
| Canvas: system, components, screens (76 artboards, 8 pages) | <https://claude.ai/artifact/JQyGyGhidKLkMkPhCG8S3U> |
| Canvas: details and motion storyboards (3 artboards) | <https://claude.ai/artifact/6eLzQQxDRsjuQxRNGZd6Ph> |
| Canvas: critique board | <https://claude.ai/artifact/4S16nMTn4zCroUVcPe3QsR> |
| Exported prototype, one file, every artboard, flow links work in-page | `design/handoff/stratum-prototype.html` |
| One image per artboard, `<screen>-<theme>-<width>.png` (79) | `design/screens/` |
| Source of every value; generators | `design/prototypes/stratum/` (`stratum.css`, `build.py`, `details.py`, `export.py`) |
| Narrative docs | `docs/design/SYSTEM.md`, `MOTION.md`, `CRITIQUE-0.md`, ADR-0022–0024 |

The canvases are private to their owner. The local prototypes are byte-identical to the canvas
artboards apart from the canvas runtime line and the stylesheet URL (checked by rebuilding and
comparing sha256 with the canvas file listing).

## Tokens

Names are the CSS custom properties in `stratum.css`; C8 keeps them.

### Colour

| Token | Light | Dark | Use |
|---|---|---|---|
| `--ground` | `#F3F0E8` | `#1C1814` | window ground |
| `--surface` | `#FAF8F3` | `#241E19` | panels, fields, popovers, dialogs |
| `--sunken` | `#EAE5DA` | `#16120F` | hover wash, code gutter, scroll track |
| `--ink` | `#1F1A15` | `#ECE5D8` | text and every grammar stroke |
| `--ink-2` | `#5A5046` | `#A89C8A` | secondary text, tree trunks, corner marks |
| `--ink-3` | `#8F8474` | `#6E6254` | disabled text only |
| `--ink-border` | `#4A4138` | `#BDB1A0` | control border (active: `--ink`) |
| `--rule` | `#CFC7B8` | `#3A322A` | hairline separators; never grammar |
| `--accent` | `#B4391B` | `#E0704F` | focus, selection, the one primary action |
| `--accent-hover` | `#982E14` | `#EB8868` | primary hover and active |
| `--accent-ink` | `#FFF8F2` | `#1C1814` | text on accent |
| `--accent-wash` | `#F2E0D6` | `#3A241B` | selected row |
| `--s2` / `--s3` / `--s4` / `--s5` | `#2A4B26` / `#3C5D78` / `#7A540D` / `#7A1F2B` | `#B5D19A` / `#8FB3CF` / `#D9A53F` / `#F8CDD2` | status class, always with its digits |
| `--warn-wash` / `--error-wash` / `--info-wash` | `#F4E8CC` / `#F2DCDC` / `#E2E6E6` | `#33291A` / `#36201F` / `#222826` | defined; banners no longer fill (CD1.4) |
| `--scrim` | ground at 78% | ground at 80% | behind dialogs |
| `--method-tint-post` | `#5E4716` | `#E7C98F` | POST, PUT, PATCH (second cue only) |
| `--method-tint-del` | `#6E2A1A` | `#ECE5D8` (ink) | DELETE |

Window chrome only: close-button hover `#C42B1C` with white glyph; native-bar fallback
`#FFFFFF`/`#000000` light, `#202020`/`#FFFFFF` dark.

### Type

| Role | Font | Size / line height | Weight |
|---|---|---|---|
| Display | Source Serif 4 | 28/1.1; endpoint title 30 | 400 |
| Display small | Source Serif 4 | 20 | 400 |
| Title | IBM Plex Sans | 15 | 600 |
| UI | IBM Plex Sans | 13/1.4 | 400, 500, 600 |
| Data | JetBrains Mono | 12, tabular figures | 400 (700 for write methods) |
| Caption | IBM Plex Sans | 11, caps, +6% tracking | 500 |

Scale 11, 12, 13, 15, 20, 28. Minimums: 11 px anywhere, find number 11.5, table and code data 12.
Serif appears in three places only: capture name, endpoint title, Key heading.

### Space, radius, borders, sizes, elevation

- Spacing `--sp-1`…`--sp-9`: 2, 4, 6, 8, 12, 16, 24, 32, 48.
- Radius: `--r-control` 2 px; `--r-data` 0.
- Borders: 1 px hairline; focus ring 2 px solid `--accent`, offset 2 px (tabs 4 px; list and
  table rows inset −2 px).
- Sizes: title bar 36, row 30 (dense 26), Key strip 32, sidebar 320 (280 at 1024 wide),
  buttons 28 (small 24), chips 20 (sidebar 24), status bar 6.
- Elevation: none. A raised surface is a 1 px ink frame plus 8 px corner marks in `--ink-2`.
  Dark theme only: buttons get a 1 px top inner highlight (ink 7%, accent-ink 22% on primary).

### The four line styles (exact)

| Meaning | Pattern | Drawn with | Used on |
|---|---|---|---|
| Observed | solid 1 px `--ink` | border, or SVG stroke 1 px on half-pixels | literal path segments, chain boxes, observed schema connectors, original URLs |
| Inferred | dash **4 on, 3 off** (7 px period), 1 px `--ink` | `linear-gradient(90deg, ink 0 4px, transparent 4px 7px)` at `7px 1px`; SVG `stroke-dasharray="4 3"` | `{id}`, types, "in every sample", "required", inferred and traffic-class chips, `[items]` connector, chain link into `{id}` |
| Withheld | 1 px `--ink` lines every **4 px at 135°** (`repeating-linear-gradient(135deg, ink 0 1px, transparent 1px 4px)`) inside a 1 px ink frame, **always with the text `[REDACTED]`** | gradient | redaction bars in code, tables, schema; Key legend |
| Uncertain | dot **1 on, 2 off** (3 px period), 1 px `--ink`, butt caps | gradient at `3px 1px`; SVG `stroke-dasharray="1 2"` | single-sample names and types, `oneOf`, every inference in a schema at a limit, one-sample pie rings, the uncertain banner edge |

Rules: patterns start at the element's left edge (background-position 0); never CSS `dashed` or
`dotted` (Chromium draws 2:1 and 1:1); grammar strokes are ink, never `--rule`; disabled is lower
contrast, never hatched; focus is never dashed; no decorative underlines (`text-decoration: none`
on links); meaning is never carried by the pattern alone (a word, label or k/n count is always
next to it). Progress is a solid ink fill, so it can never read as dashed.

### Motion

| Token | Value | Use |
|---|---|---|
| `--dur-micro` | 140 ms, ease-out | hover, press, toggle |
| `--dur-short` | 180 ms in / 120 ms out | tab underline, popover, dialog (opacity + 4 px rise) |
| `--dur-signature` | 400–560 ms, ease-in-out | import layers, reconstruction outline |
| `--dur-hold` | 600 ms linear; drain 200 ms ease-out | press-and-hold reveal |
| `--ease-out` | `cubic-bezier(0.23, 1, 0.32, 1)` | entering, responding |
| `--ease-in-out` | `cubic-bezier(0.77, 0, 0.175, 1)` | travel |

Only `transform` and `opacity` animate; numbers never tween; sequences over 400 ms skip on Esc,
click or any key. Reduced motion: no movement, opacity changes at 120 ms, progress as numbers.

## Fonts

| Font | Use | Licence | Can be bundled |
|---|---|---|---|
| IBM Plex Sans (400, 500, 600) | UI | SIL OFL 1.1 | Yes: OFL allows embedding and redistribution with software, not selling the fonts alone; ship `OFL.txt` |
| JetBrains Mono (400, 500, 700) | data | SIL OFL 1.1 | Yes, same terms |
| Source Serif 4 (400, 600; opsz 8–60) | display | SIL OFL 1.1 | Yes, same terms |

Versions are **not specified** (the prototypes load Google Fonts for study only). Assumption:
C8.2 vendors the newest release at least two weeks old as woff2, records version and licence in
`docs/design/`, and reads each `OFL.txt` for Reserved Font Names before any subsetting; if one is
declared, the files ship unmodified.

## Components

States key: D default, H hover, A active/pressed, F focus-visible, X disabled, L loading.
All six are drawn for every control on `C01-controls`.

| Component | Variants | States | Board |
|---|---|---|---|
| Button | primary (one per view: Export), secondary, ghost, icon (28×28), small (24) | D H A F X L (label stays, small fill beside it) | C01 |
| Open toggle (Key) | `is-open` = ink fill | D H A F X, open | C01, S05a |
| Segmented control | — | D H on X | C01 |
| Tabs | numbered 1–7 (Alt+number), count after label | D H on (accent number + 2 px accent underline) F X | C01, S03* |
| Search / text field, select | with `kbd` hint (Ctrl K) | D H F X | C01 |
| Checkbox | on, off, mixed | D H F X | C01, S04a |
| Switch | on, off | D H F X | C01, S04a |
| Keyboard hint `kbd` | in button, in primary | — | everywhere |
| Tooltip | ink slip | 400 ms delay, neighbours instant | C02 |
| Popover (Key) | 1 px ink frame, corner marks | open/closed | C02, S05a |
| Dialog | scrim, frame, header, footer | enter/exit | C02 (large-file ask), S04a–d |
| Toast | printed slip, bottom left, action button | 4 s, pauses on hover/focus/hidden | C02, S04b |
| Banner / ruled note | info `i`, warn `!`, error `×` (5xx top rule), uncertain (dotted edge) | — | C02 |
| Method label/toggle | GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS (weight, slant, spacing; tint optional) | toggle: unpressed ink-2, pressed ink baseline, H, F | C03, sidebar |
| Status class | digits `2 3 4 5` with gap; 8 px square swatch | — | C03, sidebar |
| Evidence chip | observed once, observed multiple, inferred (dashed), uncertain (dotted) | — | C03 |
| Traffic-class chip | api, static asset, preflight, unsupported, no response, other (dashed: inferred) | — | C03 |
| List row (endpoint) | normal, compact (1024) | D H selected F selected+F | C03, sidebar |
| Origin group header | — | — | S06j |
| Table row | normal, compact | D H selected F | C03, S03b/c/i |
| Tree row (schema) | connector solid / dashed / dotted, last | D H selected | C03, S03h |
| Code viewer | gutter + source, inline redaction bars (18 px) | — | C03, S03d/f |
| Progress | 8 px bordered block, solid fill; mini 22 px | determinate only | C03, S02, S04c |
| Presence pie | 12 / 14 / 16 px; full only at k = n, max 94% otherwise; dotted ring for one sample | — | C03 |
| Status distribution bar | 6 px | — | C03, header |
| Redaction bar | `[REDACTED]` + hatch | D H F holding (ring) revealed pending ("fetching") failed | C03, S03d/e/e2 |
| Revealed value | value + "hides in N s" + Keep shown + Hide | — | S03e2 |
| Find number / tag | `№` + zero-padded (≥ 4 digits); tag with frame; range | — | C03 |
| Scrollbar | 8 px | D H | C03 |
| Resize handle | line, grip | D H F | C03 |
| Empty-state block | glyph, title, text, action | — | C03, S03-none |
| Key strip | docked, serif heading, Ctrl L hides | — | C03, every screen |
| Path chain | origin, segment, parameter (dashed box), method (outlined) | — | S03* header |
| Evidence line | level, counts | — | S03* header |
| Section drawing | one layer per endpoint, log length | D H F (selectable) | S03-none |
| Title bar | custom (36 px, 46×36 window buttons) or under native bar | default, close hovered, no capture | S07 |
| App mark | stepped section, 1 px up to 32 px | — | S07, D01 |
| Icons | 14 px grid, 1 px square-cap strokes: search theme min max close x check lock folder file play pause chev copy sort filter import export key warning info | — | all |

## Screens

| Artboard | Notes |
|---|---|
| S01 empty, S01b drop-over | Drop zone with limits (500 MB refuse, ask above 100 MB), "Nothing leaves this computer", three-step HAR schematic with a pause control; drop-over = accent ring and wash |
| S02 import, S02b stopped | Four phases with live counts and diagnostics so far; Cancel; stopped explains the phase, what was kept and what to do |
| S03-none | Context line and section drawing of the capture; prompt to pick an endpoint |
| S03a–S03i | Explorer tabs Overview, Parameters (A8 Authorization note above the table), Headers, Request (reconstructed, redaction bars), reveal hold and revealed, Response JSON and text, Schema (sample limit → all inferences dotted), Evidence (virtual list, Jump to №) |
| S04a–S04d | Export dialog (origins, formats, two separate opt-ins, will be redacted / omitted, destination), done (toast and summary), writing, failed (nothing overwritten) |
| S05a, S05b | Key popover (Ctrl L) and full reference page |
| S06a–S06j | Invalid file, file too large, no endpoints, no JSON body, schema not inferred, no selection, search no matches, unsupported traffic, diagnostics panel, several origins |
| S07 | Custom and native title bars; drag region is every empty pixel; Snap layouts on maximize hover |
| M01, M02 | 1024×640: sidebar 280, chain hidden, find-number column hidden, evidence label and count kept |
| T01, C01–C03, D01, D02 | Token, component, detail and motion sheets |

Spec-over-brief deviations (sample cap 100, `{id}`/`{id2}`, two export opt-ins, `[REDACTED]`
text, Authorization reported not modelled, "Mean HAR time, incl. queueing") are in
`docs/design/SYSTEM.md`.

## Motion storyboards

| Name | Trigger | Frames | Duration | Easing | Reduced motion |
|---|---|---|---|---|---|
| Excavation (import) | worker phase events | 4 strata cover the window; each lifts (`translateY(-100%)`, opacity 1→0) when its phase completes; progress fill `scaleX` per event; last layer lifts; first 8 rows rise 4 px, 30 ms apart | layer 400 ms; fill 180 ms per event; rows 240 ms each; finish ≤ 1,200 ms | ease-in-out (layers), ease-out (fill, rows) | 120 ms crossfade between layers; Explorer appears at once |
| Reconstruction (template) | user switches "Group original paths" back on in Evidence | 0–320 rows converge; 320–500 segments fade to `{id}`; 500–1,060 dashed frame grows edge by edge; 1,060–1,200 "3 original paths" fades in | 1,200 ms | ease-in-out travel and frame; ease-out fades | 120 ms crossfade, frame already drawn |
| Reveal | pointer down on a redaction bar; Enter + confirm by keyboard | ring fills; at 600 ms request; cover wipes off (`translateX` 0→100%); auto-hide text; cover slides back | hold 600 ms; drain 200; wipe 200; re-hatch 160; auto-hide 10 s (`reveal.autoHideSeconds`) | linear hold; ease-out rest | ring still fills; cover crossfades 120 ms |
| Selection | pointer click on a new endpoint | row method and path FLIP to header; mono→serif crossfade at 40–60%; readouts and tabs fade in with 4 px rise from 200 ms | travel 260 ms; crossfade 120; header 180 | ease-in-out travel; ease-out fade | 120 ms crossfade, no travel |
| Button press | pointer press | `translateY(1px)`, border to ink | 140 ms in and out | ease-out | colour only |
| Tab change | tab activation | underline slides (`translateX` + `scaleX`); panel swaps at once | 180 ms | ease-out | underline jumps |
| Tooltip | hover 400 ms | opacity, scale 0.97→1 from trigger edge | 125 ms; exit 80 ms | ease-out | opacity only |
| Toast | export done | opacity + 8 px rise, bottom left | in 180, hold 4 s, out 120 | ease-out | opacity only |
| Copy confirmation | copy | icon crossfades to check; "Copied" 1.5 s | 140 ms each way | ease-out | instant swap |
| Filter toggle | toggle | chip fill; list re-filters at once | chip 140, list 0 | ease-out | same |
| Sort | sort change | rows FLIP to new places; arrow turns | 200 ms, only if ≤ 40 visible rows move | ease-in-out | instant reorder |

Never animated: arrow/Home/End/Page keys, typing and results, row hover, Ctrl L, Ctrl K, theme
switch, focus rings, scrolling and resizing, numbers.

## What each build chunk takes

| Chunk | Builds | From |
|---|---|---|
| C8.2 tokens + fonts | every token above as CSS custom properties, both themes; vendored fonts | T01, this file |
| C8.3 line grammar + primitives | grammar classes (gradients and SVG at exact patterns), buttons, fields, checkbox, switch, segmented, tabs, chips, method and status labels, pie, distribution, progress, redaction bar, find number, icons, mark | T01, C01, C03, D01 |
| C8.4 motion language | duration and easing tokens, reduced-motion switch, skip rule | T01, D02, MOTION.md |
| C8.5 shell + title bar | window frame, title bar (native by default, custom behind a switch, ADR-0008), sidebar frame, Key strip, scrollbar, resize handle, overlays (tooltip, popover, dialog, toast, banners) | S07, C02, C03 |
| C9.2 import | S01, S01b, S02, S02b, S06a, S06b, large-file dialog | |
| C9.3 sidebar | list rows, filter, origin select and groups, method toggles, hidden count | S03*, S06g, S06j |
| C9.4 overview | header, chain, evidence line, readouts, claims, S03-none context and section | S03a, S03-none |
| C9.5 parameters + headers | tables, A8 note | S03b, S03c |
| C9.6 bodies + schemas | code viewer, response selectors, schema tree | S03d, S03f, S03g, S03h, S06d, S06e |
| C9.7 evidence + reveal | evidence list, Jump to №, reveal states | S03i, S03e, S03e2 |
| C9.8 export dialog | S04a–S04d | |
| C9.9 states | S06c, S06f, S06h, S06i, M01, M02 | |
| C10.2 excavation | storyboard 1 | D02 |
| C10.3 reconstruction | storyboard 2 (safe-to-cut 2) | D02 |
| C10.4 micro-interactions | storyboards 3 (reveal wipe), 4 and 5 | D02 |

## Line-grammar check (CD1.5)

Every element with a dashed, dotted or hatched pattern on all 79 artboards was listed from the DOM
with playwright (computed borders, gradient backgrounds, SVG dasharrays). Found and fixed in the
design:

| Element | Problem | Fix |
|---|---|---|
| Parameters A8 note glyph (S03b, M01, S05a) | hatched swatch without `[REDACTED]` | the note uses the info glyph `i`; the text already says the value stays withheld |
| Export "Will be redacted" (S04a) | hatched swatches next to header names, without `[REDACTED]` | swatches removed; one real redaction bar: "Each is written as [REDACTED]" |
| C01 and C03 labels, D02 Normalizing frame | still described "ranging-pole bands" (dropped in CD1.3 because they read as dashes) | text now says solid fill |
| T01 observed and uncertain rows | said SVG glyphs 1.5 px and round caps | 1 px on half-pixels, butt caps, as drawn |

After the fix the only hatches outside redaction bars are the Withheld rows of the legends (Key
strip, popover, page, T01, D01). The reveal ring uses `stroke-dasharray` to draw a solid arc; it is
a timer, not a grammar line. Both canvases were republished with these fixes, and with their
stylesheet link corrected: Git Bash had rewritten `/_blob/…` to a local Windows path when the
generators ran, so the link pointed at a file the canvas cannot load. Run the generators with
`MSYS_NO_PATHCONV=1` from Git Bash.

## Gaps and assumptions

| Gap (not specified) | Assumption the build makes |
|---|---|
| Layout between 1024 and 1280 wide, and above 1280 | Compact rules (sidebar 280, chain and find-number column hidden) below 1280; main column fluid above |
| Theme at first launch | Follows the OS `prefers-color-scheme`; the toggle overrides it |
| Windows forced colours / high contrast (gradients are removed) | Grammar falls back to SVG strokes in system colours; checked in C11.1 |
| Display scaling 125% and 150% | Patterns stay in CSS px; checked at both in C8.3 |
| Font versions and Reserved Font Names | See Fonts |
| S01 "schematic loop, 12 s" is not storyboarded and conflicts with "nothing loops" | Shown static, three steps; animating it waits for a storyboard |
| Sidebar resize limits | 280 px minimum, 480 px maximum |
| Reveal pending ("fetching") and failed are text only, not drawn | Same bar, text as in MOTION.md |
| Explorer with no endpoint selected at 1024 | Context line wraps; section drawing keeps its log scale in the narrower column |
| D01 details sheet exists in light only | Dark uses the same measurements with dark tokens |
| S06j context line still says "2 origins (static… holds assets only)" while the list shows a second API origin | The context line is computed from the data |
| Prototype CSS sets durations to 0 under reduced motion; MOTION.md keeps 120 ms opacity | MOTION.md wins |
| A keyboard shortcut for the theme switch | None; the button is in the tab order |
| App icon for the executable and installer | Drawn from the app mark at 16, 32, 48 and 256 px |
| Context menus | None in v1 |
