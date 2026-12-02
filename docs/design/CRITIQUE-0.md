# Critique 0: Stratum

CD1.4. There are two critiques: my own, as design director, and the second-opinion subagent's, given the artboards and the brief. Both led to fixes in the same commit.

- **Captures:** `design/handoff/cd1-4/` holds the squint tests; `cd1-2/` and `cd1-3/` hold every artboard after the fixes.
- **Canvases:**
  - Stratum System: <https://claude.ai/artifact/JQyGyGhidKLkMkPhCG8S3U>
  - Stratum Details and Motion: <https://claude.ai/artifact/6eLzQQxDRsjuQxRNGZd6Ph>
  - Stratum Critique (this document as a board): <https://claude.ai/artifact/4S16nMTn4zCroUVcPe3QsR>

## 1. My critique

### 1.1 Squint test (Explorer, `S03b`, both themes, 6 px blur)

| | Before | After |
|---|---|---|
| 1st | the black METHOD box in the path chain | the endpoint title `/users/{id}` (serif, 30 px) |
| 2nd | four filled method-filter chips in the sidebar | the evidence line ("Inferred from multiple samples · 5,000 requests · 4,212 original paths") |
| 3rd | Export, then the 10 px green status bar and the grey Authorization banner | Export (the only vermilion block) |

Fixes:
- The METHOD box is outlined.
- The method filters are toggles, not filled blocks. Pressed has an ink baseline; unpressed is ink-2.
- The status bar dropped from 10 px to 6 px.
- The Authorization note is a plain line, not a grey block.
- The title grew from 26 px to 30 px.
- The evidence level moved out of a chip next to the title onto its own line under it. It is set in ink, with its counts.

### 1.2 Line-grammar audit

Every dashed, dotted and hatched element on every light artboard was listed from the DOM (playwright; the dark twins share the markup). Each one sits in one of these places:

| Style | Where it appears | Meaning |
|---|---|---|
| Dashed | `{id}`/`{id2}` in list, title, chain, tables, evidence URLs; types; "in every sample"; "required"; evidence glyphs; the inferred chip; traffic-class chips; the `[items]` connector; the chain link and box into `{id}` | inferred |
| Dotted | single-sample names and types (`debug`, `beta_flag`); a schema at the sample limit (every type, "required" and `oneOf`); the uncertain banner frame; one-sample pie rings; evidence glyphs | uncertain |
| Hatched | redaction bars with `[REDACTED]` (code, tables, schema `session_token`); the A8 note glyph; "Will be redacted" in Export | withheld |
| All three | the Key strip, Key popover, Key page, tokens sheet, details sheet | the legend itself |

Decorative uses I found and removed:
- **The app mark** drew a dashed rule and a hatched band as ornament. It is now three strata in solid rules, with the bottom band filled.
- **The Key icon** had a dashed line. It is solid now.
- **Diagnostics chips** used a dotted border to mean "warning". A warning is not "uncertain", so they now carry a solid border and a `!`.

### 1.3 Sameness audit

| Looked like | Where | Change |
|---|---|---|
| A generic underline tab bar (any SaaS) | the Explorer tabs | Numbered tabs (1–7, Alt+number), the number in data type, the current tab underlined in vermilion |
| A generic "Choose an item" empty state | `S03-none` | Kept a short prompt, and added a section drawing of the capture: one layer per endpoint, length = requests on a log scale, each layer selectable |
| A dark rounded pill toast (Sonner, macOS) | `C02` toast | A printed slip: surface ground, 1 px ink frame, square corners |
| A VS Code status bar | the docked Key strip | The strip's "Key" heading takes the serif display face (one of its three places), so it reads as a legend, not a status bar |
| A Postman or Insomnia layout (list, tabs, table) | the Explorer overall | Kept on purpose: users rely on that convention (REFERENCES principle 7). Its identity comes from the grammar, chain, find numbers and section |

### 1.4 Density, legibility and contrast at 1024×640, both themes

- **Fit:** no element overflows its frame or the sidebar on any of the 72 artboards (playwright, DOM measurement).
- **At 1024 wide:**
  - The evidence line keeps its level and the request count.
  - The method label goes.
  - The find-number column gives way while the Evidence column stays.
  - The path chain hides.
- **Contrast failures found and fixed:**

| Element | Was (light / dark) | Fix |
|---|---|---|
| Tab numbers in ink-3 | 3.2 / 3.0 | ink-2, 6.9 / 6.5 |
| Unpressed method toggles in ink-3 | 3.5 / 2.8 | ink-2 text and edge, 7.4 / 6.1 |
| 4xx amber on the sunken Evidence rows (light) | 4.28 | `#7A540D`, at least 5.3 on every light surface |

- **What now passes:**
  - all text on the selected-row wash and on the info, warn and error washes: 5.3 or more;
  - status colours on any surface: 5.3 or more;
  - grammar strokes (ink on any ground, sunken or wash): 11.6 or more;
  - tree trunks (ink-2): 6.5 or more.
- **Not resolved:**
  - The dotted pattern (1 px on, 2 off) covers a third of its length, so its perceived weight is lower than its colour contrast suggests. It always sits beside text that says "Uncertain", "seen once" or a k/n count, so meaning never rests on the dots. An artboard note records this.
  - The 4xx amber and the accent are close in lightness (1.14). The accent never encodes status, and 4xx always shows its digits. An artboard note records this.

### 1.5 States

| Component | default | hover | active | focus-visible | disabled | loading |
|---|---|---|---|---|---|---|
| Buttons (four kinds), open toggle, segmented control, tab, search field, checkbox, switch | C01 | C01 | C01 | C01 | C01 | C01 |
| Method toggle chip | C01, sidebar | sidebar | pressed | focus ring | n/a (filters never disable) | n/a |
| List row | C03 | C03 | selected | C03 | n/a | n/a (rows exist only after analysis) |
| Table and tree rows | C03 | C03 | selected | C03 | n/a | n/a |
| Redaction bar | C03 | C03 | holding | C03 | n/a | pending ("fetching", MOTION.md) |

Screens with their empty, loading and error forms:

| Screen | Empty | Loading | Error |
|---|---|---|---|
| Import | `S01` | `S02` | `S06a`, `S06b`, and `S02b` (new: the worker stopped) |
| Explorer | `S03-none`, `S06c`, `S06g` | `S02` (analysis happens before the Explorer) | `S06h`, `S06i` |
| Response and Schema | `S06d`, `S06e` | none needed: bodies are analysed during import | the `S03g` notice |
| Export | n/a | `S04c` (new) | `S04d` (new: write failed, nothing overwritten) |
| Reveal | n/a | pending, in MOTION.md | failed, in MOTION.md |

### 1.6 What I changed

- The squint fixes in 1.1.
- The mark, the Key icon and the diagnostics chips (1.2).
- Numbered tabs, the section of the capture, the slip toast and the serif Key heading (1.3).
- The three contrast fixes and the compact evidence line (1.4).
- New boards `S02b`, `S04c` and `S04d` (1.5).

## 2. Second opinion

The subagent was given the captures and the brief, but not my critique. It was asked "Is there anything here you have seen in another product?" and "What looks unfinished?". Its verdict was "agree with changes". What follows is its answer, condensed, and what was done about each point.

### 2.1 Seen elsewhere

| Its finding | Done |
|---|---|
| Ctrl K filter (Linear, GitHub), a docked Problems-style panel (VS Code), an Evidence table like the DevTools Network panel, Harvey-ball pies, numbered tabs: conventions users rely on, fine | kept |
| The amber "!" box (`S04a`) and grey "i" box (`S03d`) look like Bootstrap or Primer alerts | **Fixed.** Banners are ruled notes: top and bottom hairline, no wash. The glyph carries the class colour; error keeps a 5xx top rule |
| Boxed stat tiles in `S03-none` look like a SaaS dashboard | **Fixed.** One context line between rules |
| At 16 px the app mark (three level bars) reads as a hamburger menu | **Fixed.** A stepped section: a stratum boundary with a cut, plus a filled base layer |

### 2.2 Unfinished

| Its finding | Done |
|---|---|
| `S01` is half a grey "demo slot" | **Fixed.** A three-step schematic in the app's own style, with a pause control (an artboard note records that its motion is not storyboarded) |
| The C03 tree legend overlaps itself | **Fixed:** full width, shorter notes |
| The `S03d` gutter drifts on lines 5–7 | **Fixed:** redaction bars and buttons inside code are 18 px, matching the 20 px line height; checked by measuring the gutter against the source on every board |
| The "in every sample", "seen once" and "required" underlines are confusing; dotted might read as a tooltip hint | **Answered, not changed.** The DOM audit shows "in every sample" is dashed (inferred). Every dotted underline is Uncertain; the dotted "required" in `S03h` is right, because the sample limit makes every inference there Uncertain. The app has no dotted tooltip hint, so the style keeps one meaning (artboard note on `S03b`) |
| `S03i` uppercases the captured origin in a caption (hard constraint 1) | **Fixed.** The value is set in data type, as captured. No other caption contains capture data (checked) |
| "Methods without colour" is not true for POST, PUT and DELETE | **Fixed.** The claim now says the method is always its word: weight marks writes, slant marks PATCH, HEAD and OPTIONS, and DELETE is letter-spaced. The dark DELETE tint (next to the accent) is now ink |
| Middle truncation not applied; `/products/{i…` cut inside a brace | **Fixed.** Thresholds and columns are set so every real path fits whole or truncates in the middle. A DOM check finds no truncated path or class cell on any board |
| `2345` reads as one number; the evidence column has no header | **Fixed.** A gap separates the digits; the header reads "req · classes · ev" |
| Tab focus touches the text; table-row focus is a bar; disabled Key looks like default | **Fixed:** tab focus offset 4 px, table rows use the full ring, disabled open-toggle is distinct |
| The `S06i` row rules end at different x | **Fixed:** fixed table layout |
| "1 origin" in `S03-none` vs two in Export | **Fixed:** "2 origins (static.example.test holds assets only)" |
| Missing: Evidence paging, several origins, drag-over | **Added.** Virtual list with "Jump to №" (`S03i`), `S06j` grouped by origin, `S01b` drop-over |
| Remove the amber so vermilion stays the only signal | **Not taken.** The brief allows semantic colour for warnings. Amber now appears only as a glyph or label colour and as 4xx, never as a filled box |

### 2.3 Final checks

- 76 boards, recaptured.
- DOM checks show no frame overflow, no sidebar overflow, no clipped path or class cell, and no gutter drift.
- Squint "after" captures are in `cd1-4/`.
