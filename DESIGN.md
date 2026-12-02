---
name: API Archaeologist
description: Stratum, a survey-sheet interface for reading captured API traffic honestly.
colors:
  ground: "#F3F0E8"
  surface: "#FAF8F3"
  sunken: "#EAE5DA"
  ink: "#1F1A15"
  ink-2: "#5A5046"
  ink-3: "#8F8474"
  ink-border: "#4A4138"
  rule: "#CFC7B8"
  accent: "#B4391B"
  accent-hover: "#982E14"
  accent-ink: "#FFF8F2"
  accent-wash: "#F2E0D6"
  s2: "#2A4B26"
  s3: "#3C5D78"
  s4: "#7A540D"
  s5: "#7A1F2B"
  warn-wash: "#F4E8CC"
  error-wash: "#F2DCDC"
  info-wash: "#E2E6E6"
  scrim: "rgba(243, 240, 232, 0.78)"
  method-tint-post: "#5E4716"
  method-tint-del: "#6E2A1A"
  ground-dark: "#1C1814"
  surface-dark: "#241E19"
  sunken-dark: "#16120F"
  ink-dark: "#ECE5D8"
  ink-2-dark: "#A89C8A"
  ink-3-dark: "#6E6254"
  ink-border-dark: "#BDB1A0"
  rule-dark: "#3A322A"
  accent-dark: "#E0704F"
  accent-hover-dark: "#EB8868"
  accent-ink-dark: "#1C1814"
  accent-wash-dark: "#3A241B"
  s2-dark: "#B5D19A"
  s3-dark: "#8FB3CF"
  s4-dark: "#D9A53F"
  s5-dark: "#F8CDD2"
  warn-wash-dark: "#33291A"
  error-wash-dark: "#36201F"
  info-wash-dark: "#222826"
  scrim-dark: "rgba(28, 24, 20, 0.80)"
  method-tint-post-dark: "#E7C98F"
  method-tint-del-dark: "#ECE5D8"
  chrome-close-hover: "#C42B1C"
typography:
  display:
    fontFamily: "Source Serif 4, Georgia, serif"
    fontSize: "28px"
    fontWeight: 400
    lineHeight: 1.1
  display-small:
    fontFamily: "Source Serif 4, Georgia, serif"
    fontSize: "20px"
    fontWeight: 400
  title:
    fontFamily: "IBM Plex Sans, Segoe UI, sans-serif"
    fontSize: "15px"
    fontWeight: 600
  body:
    fontFamily: "IBM Plex Sans, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.4
  data:
    fontFamily: "JetBrains Mono, Consolas, monospace"
    fontSize: "12px"
    fontWeight: 400
    fontFeature: "tnum"
  caption:
    fontFamily: "IBM Plex Sans, Segoe UI, sans-serif"
    fontSize: "11px"
    fontWeight: 500
    letterSpacing: "0.06em"
rounded:
  control: "2px"
  data: "0px"
spacing:
  sp-1: "2px"
  sp-2: "4px"
  sp-3: "6px"
  sp-4: "8px"
  sp-5: "12px"
  sp-6: "16px"
  sp-7: "24px"
  sp-8: "32px"
  sp-9: "48px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.control}"
    height: "28px"
    padding: "0 12px"
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
  button-secondary:
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "28px"
    padding: "0 12px"
  list-row:
    height: "30px"
    rounded: "{rounded.data}"
  list-row-selected:
    backgroundColor: "{colors.accent-wash}"
  chip:
    height: "20px"
    rounded: "{rounded.control}"
---

# Design System: API Archaeologist

Values here are copied from `design/HANDOFF_SUMMARY.md`, the source of truth; if the two
disagree, the handoff wins and this file is corrected. Where the handoff only assumes a value
(its "Gaps and assumptions" table), this file says **assumption**. A value the handoff does not
give is left out (for example the secondary button's fill). Motion, focus rings and line
patterns do not fit the frontmatter schema and are stated in prose. No Impeccable sidecar is
written: it would need invented tonal ramps, and the live panel it feeds is not used here.

## Overview

**Creative North Star: "The Survey Sheet"**

An excavation recording sheet set as a developer tool. Chalk ground, ink lines, one vermilion
mark. Every mark on the page is a recorded fact, a labelled reading of facts, or a withheld
value, and the kind of line says which; a key to the four lines is always one click away.
Requests are numbered like finds (`№ 0142`), counts sit right-aligned in tabular figures, and
status classes always print their digits.

**Key Characteristics:**
- One line grammar, never decoration: solid observed, dashed inferred, hatched withheld,
  dotted uncertain, each always beside a word or a k/n count.
- Warm low-chroma earth neutrals; colour spent on focus, selection, the primary action and
  status digits.
- Machined shape: 2 px control corners, square data, 1 px hairlines, no shadows.
- Three type roles; the serif in exactly three places.

## Colors

Soil-chart neutrals with one survey-vermilion signal; dark is umber charcoal, not grey.

### Primary
- **Survey Vermilion** (accent): focus ring, selection bar and wash, the one primary action
  per view (Export), the current tab's number and underline, the drop-over ring and wash.

### Neutral
- **Chalk / Umber Charcoal** (ground): the window ground.
- **Paper** (surface): panels, fields, popovers, dialogs.
- **Trench** (sunken): hover wash, code gutter, scroll track.
- **Ink** (ink): text and every grammar stroke. **Ink 2**: secondary text, tree trunks,
  corner marks. **Ink 3**: disabled text only. **Border Ink**: control borders (active: ink).
- **Rule** (rule): hairline separators, about 1.4:1, so never a grammar stroke.
- **Washes** (warn, error, info): defined; banners no longer fill (CD1.4). **Scrim**: ground
  at 78% (dark 80%) behind dialogs.

### Status and methods
- **s2–s5** (2xx green, 3xx blue, 4xx ochre, 5xx madder): status class only, always with its
  digits. **Method tints** (POST/PUT/PATCH, DELETE): a second cue only; dark DELETE is ink.
- **Window chrome only:** close-button hover `#C42B1C` with a white glyph.

**The Ink Rule.** Grammar strokes are drawn in ink, never in the rule colour.
**The Signal Rule.** Vermilion marks focus, selection, the current tab, drop-over and the one
primary action. It never appears on progress, loading or a revealed value.

## Typography

**Display Font:** Source Serif 4, 400 and 600, optical sizes 8–60 (Georgia fallback)
**Body Font:** IBM Plex Sans, 400, 500, 600 (Segoe UI fallback)
**Data Font:** JetBrains Mono, 400, 500, 700 (Consolas fallback)

**Bundled** (C8.2b): unmodified upstream woff2, local URLs only, all SIL OFL 1.1. IBM Plex
Sans 1.1.0 (Reserved Font Name "Plex"), JetBrains Mono 2.304 (none; italics for slanted
methods), Source Serif 4 4.005 variable (Reserved Font Name "Source"). Licence texts ship in
`public/licenses/`; details in `THIRD_PARTY_NOTICES.md`. Figures are tabular in data (JetBrains
Mono is monospaced; Plex uses `tabular-nums`).

**Character:** Plex for the interface; JetBrains Mono for data because its № and dotted zero
stay clear at 12 px (DIRECTION.md); the serif only names the capture, the endpoint and the Key.

### Hierarchy
- **Display** (400, 28/1.1; endpoint title 30): capture name and endpoint title.
- **Display small** (400, 20): Key heading.
- **Title** (600, 15): panel and dialog titles.
- **Body** (400/500/600, 13/1.4): interface text.
- **Data** (400, 12, tabular; 700 for write methods): paths, values, counts, find numbers.
- **Caption** (Plex 500, 11, caps, +6%): captions, chain labels, chips.

**The Three Places Rule.** The serif appears only on the capture name, the endpoint title and
the Key heading. **The Floor Rule.** Nothing under 11 px; find numbers 11.5; table and code
data 12.

## Layout

Title bar 36, sidebar 320, rows 30 (dense 26), Key strip 32 docked at the bottom, status
distribution bar 6, minimum window 1024×640. Spacing steps 2–48 px; counts right-aligned.
**Assumptions (handoff Gaps):** below 1280 wide the sidebar is 280 and the path chain and
find-number column hide; the main column is fluid above 1280; the sidebar resizes from 280 to
480; first launch follows the OS colour scheme; no context menus in v1; the empty-state
schematic is static; forced colours fall back to SVG strokes in system colours (checked C11.1).

## Elevation & Depth

None. A raised surface (popover, dialog, toast) is a 1 px ink frame with 8 px corner marks
in ink 2; a scrim sits behind dialogs. Dark theme only: buttons get a 1 px top inner highlight
(ink at 7%, accent-ink at 22% on primary), never a drop shadow.

**The No-Shadow Rule.** Depth is a frame and corner marks, never a shadow or blur.

## Shapes

2 px corners on controls, square on data surfaces, 1 px hairlines. Focus ring 2 px solid
accent, offset 2 px (tabs 4 px, list and table rows inset −2 px). Line patterns: inferred
dash 4 on / 3 off; uncertain dot 1 on / 2 off, butt caps; withheld 1 px ink every 4 px at 135°
in a 1 px frame with `[REDACTED]`. Patterns start at the left edge and are drawn with
gradients or SVG at the exact pattern, never CSS `dashed` or `dotted`. Fills never carry
line-grammar meaning; the pie wedge is a proportion, always with its k/n text.

## Components

Every interactive component has default, hover, active, focus-visible, disabled and loading
states (handoff, Components). Disabled is lower contrast, never hatched; focus is never dashed.

### Buttons
- **Shape:** 28 px tall (small 24), 12 px side padding, 1 px border, 2 px radius.
- **Primary:** vermilion fill, one per view. **Secondary / ghost / icon (28×28)** in ink.
- **Press:** `translateY(1px)`, border to ink. **Loading:** label stays, a small solid fill
  beside it.

### Methods
- Always the word, in data type. GET regular; POST and PUT bold; PATCH bold italic; HEAD and
  OPTIONS slanted; DELETE bold and letter-spaced. Tint only as a second cue; never a coloured
  badge.

### Chips
- Evidence and traffic-class chips, 20 px (sidebar 24): observed solid, inferred dashed,
  uncertain dotted, always with the word.

### Lists and tables
- Rows 30 px, 2 px selection bar plus accent wash, inset focus ring, middle truncation of
  long paths, find numbers `№` plus digits padded to the capture's largest (at least 4).

### Signature: the Key
- The legend of the four lines, docked as a 32 px strip (Ctrl L hides it) and as a popover.

### Motion (all components)
- Tokens: micro 140 ms ease-out (hover, press, toggle); short 180 ms in / 120 ms out (tab
  underline, popover, dialog: opacity and a 4 px rise); signature 400–560 ms ease-in-out
  (import layers, reconstruction); hold 600 ms linear, drain 200 ms ease-out (reveal).
  Ease-out `cubic-bezier(0.23, 1, 0.32, 1)` enters and responds; ease-in-out
  `cubic-bezier(0.77, 0, 0.175, 1)` travels.
- Only `transform` and `opacity` animate; numbers never tween; any sequence over 400 ms skips
  on Esc, click or any key.
- Never animated: arrow, Home, End and Page keys, typing and results, row hover, Ctrl K,
  Ctrl L, theme switch, focus rings, scrolling and resizing, numbers.
- Reduced motion: no movement; opacity changes at 120 ms; progress shown as numbers
  (MOTION.md wins over the prototype's 0 ms).

## Do's and Don'ts

### Do:
- **Do** read every value from a token; no hard-coded colour, radius, size or duration.
- **Do** put a word or a k/n count beside every pattern.
- **Do** keep reduced motion working; it is never cut.

### Don't:
- **Don't** use gradients for shading, glass, glow, nested cards, pills everywhere, emoji
  icons or rainbow method badges (BRIEF.md).
- **Don't** theme it: no parchment, sepia, treasure maps or tools of the trade.
- **Don't** use a dash, dot or hatch as ornament, or hatch a disabled control.

## Taste skill settings

design-taste-frontend (tasteskill 2.5.1) is written for marketing pages. It is configured for
a dense product interface and used only for its anti-generic rules:

| Setting | Value | Why |
|---|---|---|
| page kind | `software` | developer tool |
| `data-radius` | `sharp` | the skill's value for developer tools; Stratum is 2 px / 0 |
| `data-buttons` | `solid` | one filled primary, outlined secondary |
| `data-motion` | `off` | its hover lifts, zooms and card loops are not used; Stratum motion rules govern |
| `data-ground`, effects, scenes, moments | none | landing-page devices |
| gate, photographs, page plan, one-section-per-screen | not used | page rules, not product UI |

Used: type (bundled faces, tabular figures, one heading scale), colour (no violet, no
decorative gradients, one accent, contrast checked), spacing (equal edges, one radius scale,
at most two boxes deep) and copy (headings name things, buttons are a verb and an object, no
filler words, one fact in one wording).
