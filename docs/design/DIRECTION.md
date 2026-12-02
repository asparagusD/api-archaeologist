# Design direction: Stratum

Chosen in CD1.1 (decision: [ADR-0022](../adr/ADR-0022-stratum-design-direction.md)).
Canvas: <https://claude.ai/artifact/7pjFwNKnYFAboELRi7pUTR> (private). Captures:
`design/handoff/cd1-1-*.png`; prototypes: `design/prototypes/*.html`.

Superseded in details by `design/HANDOFF_SUMMARY.md` (noted in C8.1): corner marks are ink 2,
not the rule colour, and the Key strip hides with Ctrl L, not K. Build from the handoff.

## The three directions

| | A · Survey sheet | B · Night trench | C · Section |
|---|---|---|---|
| Ground | chalk `#F3F0E8`, ink `#1F1A15` | umber charcoal `#1C1814`, ink `#ECE5D8` | Munsell grey `#E8E3D9`, umber index `#2A231C` |
| Accent | survey vermilion `#B4391B` | verdigris `#5BB09C` | survey vermilion `#B4391B` |
| Type | IBM Plex Sans / IBM Plex Mono / Source Serif 4 display | Hanken Grotesk / JetBrains Mono | Atkinson Hyperlegible Next / Mono |
| Key | popover under its button | docked strip, bottom | permanent right column |
| Signature | catalogue entry: serif endpoint title over a context-sheet field grid | instrument readouts, segmented meter | path tree with grammar connectors, path as a chain of boxes |

## Scores (1–5)

Mine, from the captures and measured contrast; the second opinion's in brackets.

| Criterion | A | B | C |
|---|---|---|---|
| Distinctiveness | 4 [4] | 3 [3] | 5 [5] |
| Legibility at high density | 3 [4] | 5 [3] | 3 [3] |
| Faithfulness to the line grammar | 4 [4] | 3 [3] | 5 [2] |
| Accessibility | 5 [3] | 4 [3] | 4 [2] |
| Buildable in a desktop webview | 5 [5] | 5 [5] | 3 [3] |
| **Total** | **21 [20]** | **20 [17]** | **20 [15]** |

The reviewer marked C's grammar down for things my score missed: the withheld cell shows a
hatch with no word, "seen once" and the "+45" count are dropped, and the METHOD box has a
2 px weight the grammar does not define. I accept that; C is rejected as a base.

Measured contrast (WCAG ratio against the ground):

- A: ink 15.2, secondary 6.9, accent 5.2, 2xx 5.5, 4xx 4.7, 5xx 6.4.
- B: ink 14.1, secondary 6.5, accent 6.8. Accent against 2xx green: **1.08**, so they are
  told apart by hue alone.
- C: tree trunk on the index column 2.6, below 3:1.

## The choice: A, Survey sheet

A has the most faithful grammar with the fewest special cases: the solid `/users/`, the
dashed `{id}` and types, "required" dashed, "seen once" dotted, and the hatch always paired
with the word "withheld". It is plain CSS (grid, borders, inline SVG) and needs no tree
widget. Its weakness is density; the borrowings below fix that.

## What we take from the other two

From B:

- The Key as a docked strip along the bottom edge (32 px), toggled with K, replacing A's
  popover, which hid the Status and Values columns.
- Status as a readout that spells out the counts (`200 ×44 · 404 ×3 · 500 ×1`) beside a
  **continuous** proportional bar. B's five-cell meter is not taken: it rounds three errors
  in 48 up to 40 % of the bar, a claim the capture does not support.
- JetBrains Mono as the data face: its № and dotted zero are clear at 12 px, while Plex
  Mono's № is cramped at that size.
- The umber charcoal dark theme, with the accent kept as vermilion (lifted to `#E0704F`,
  5.6:1 on `#1C1814`), not verdigris.

From C:

- The path chain as the endpoint header: origin, literal segments in solid 1 px frames,
  parameters in dashed 1 px frames, method last. Always 1 px, never 2 px.
- Tree connectors that carry the grammar, kept for a later optional "grouped by path"
  view, not the default list.
- Atkinson Hyperlegible Next and Mono, recorded as pairing 2 (below).

## Decisions carried into CD1.2

- **Accent: survey vermilion.** It is the red of ranging poles, reads as a surveyor's mark on
  chalk, and does not collide with the 2xx green. Verdigris is rejected: 1.08:1 against
  success.
- **Type pairings.**
  1. IBM Plex Sans (UI, 13 px) + JetBrains Mono (data, 12 px) + Source Serif 4 display
     (capture name, endpoint title, Key heading; nowhere else). Chosen.
  2. Atkinson Hyperlegible Next + Atkinson Hyperlegible Mono, with no display face. This is
     the fallback if CD1.4 finds pairing 1 illegible at density.

  All are OFL and will be bundled locally (licences recorded in CD1.2).
- **Registration marks** stay on panel corners only, in the rule colour, never on data
  cells, so they cannot read as "observed". The second opinion asked to remove them; the
  brief requires them.
- **Key button open state** is an inverted fill. The focus ring (2 px solid vermilion,
  offset 2 px) means focus only.
- **Methods** are told apart by weight and slant first (GET regular, POST/PUT semibold,
  PATCH semibold italic, DELETE semibold), with a restrained tint only as a second cue.
- **The selection marker** in the list is a 2 px vermilion bar inside the row, drawn as a
  border, not a shadow.

## Open for CD1.2–CD1.4

- Hairline rules are about 1.4:1. That is decorative separation, so every grammar stroke
  must be drawn in ink, never in the rule colour.
- Sidebar density at 30 px rows versus B's 28 px: decide with real endpoint counts.
- A 12 px presence pie next to `k/n` text: check its legibility in the webview at 125 % and
  150 % scaling.
