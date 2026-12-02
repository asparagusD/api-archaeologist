# Design critique, round 2 (C10.7)

Scope: every screen and state of the app (empty with its demo, drop-over, import, Explorer and
its seven tabs, reveal, Export dialog, Key popover and page, error and empty states, 1024
compact) in both themes, against the handoff artboards (S01–S07, C01–C03, D01, M01, M02).
Polish only: no new features.

## Method

- `npm run shots` (138 files: both themes, 1280×800 and 1024×640, 4× details) before and after
  every fix; each changed screen looked at.
- Primitives measured on the live page at 4× (playwright-core, Edge), not judged from images.
  Every value matches the handoff: buttons 28 / 24 px, 12 px sides, 1 px edge, 2 px radius;
  focus rings 2 px solid, offset 2 (buttons), 4 (tabs), −2 (list rows); rows 30 px; sidebar
  chips 24 px; title bar 36; Key strip 32; sidebar 320 / 280; status bar 6; icons 14; corner
  marks 8; the line styles dash 4/3 (7 px period), dot 1/2 (3 px period), hatch 135° every
  4 px; presence pies 12 and 16 px.
- Impeccable critique as two isolated subagents: Assessment A (design review with the rubric:
  28/40 on Nielsen's heuristics) and Assessment B (detector and browser evidence). Impeccable's
  interview step was not run: CLAUDE.md says decide without stopping to ask. Typeset, layout
  and polish lenses were part of Assessment A's brief and of the fixes below.
- Detector `impeccable detect --json src/ui src/lab src/styles`: `[]` before and after. URL
  scans: cream-palette (the ground token, by design), repeating-stripes-gradient (the
  withheld hatch, which carries meaning: false positive), text-occlusion (the demo's menu
  over a request row: intended), straggler at 1024 (one word on the intro's last line),
  repeated text in the grammar lab (specimens: false positive), low contrast on the lab's
  loading buttons (a 0.55-opacity label beside its progress block, brief) and on disabled
  checkboxes (exempt).
- Browser evidence (B): no console errors, no text under 11 px, 0 contrast failures among 163
  visible text elements per theme, no shadow except the handoff's dark-theme 1 px top highlight,
  no blur, radii only 0 and 2 px, no CSS dashed or dotted, transitions on transform and
  opacity only.
- design-taste-frontend anti-patterns (the ones that apply to an app): one button pair, one
  radius scale, one link look, at most two boxes deep, one heading scale, no violet, no fade on
  scroll, a pause on anything moving past 5 s (the demo has one), buttons a verb and an object.
  Nothing failed.

## Findings and outcomes

Severity after triage. "A" is Assessment A, "B" Assessment B, "2nd" the independent review,
"M" my own measurement.

| # | Severity | Finding (measured) | Where | Outcome |
|---|---|---|---|---|
| 1 | Major | Evidence chips ragged: started at x 976 and 1070 (94 px apart); S03a keeps one column (M) | Overview | Fixed `6fde338` (C10.7a): one subgrid column, chips at x 976 (1280) and 720 (1024) |
| 2 | Major | A 1/1 pie drew a full disc over the dotted one-sample ring: read as "always" (A) | Parameters, Headers, Schema | Fixed `5aafe79` (C10.7b): the fill stays 1 px inside the dotted ring |
| 3 | Major | Observed claims showed no count beside inferred ones with "3 of 3" (A) | Overview | Fixed `ed86486` (C10.7c): every claim shows its k of n |
| 4 | Major | Status strip stretched to ~480 px, heavier than the title, read as finished progress; S03a ~120 px (A, 2nd) | readouts | Fixed `f93faf7` (C10.7d): fixed 120 px (`--size-status-dist`) |
| 5 | Major | Spec ids in copy: "(N2)", "(N3)", "(inferred, A21)", "(A5)" (A, 2nd) | Overview, Parameters, Headers, Schema | Fixed `b1cffdd` (C10.7e) |
| 6 | Major | Chain: origin cut to "https://paths.exam…", no connectors, a long template wrapped into two rows (A, 2nd, M) | header | Fixed `faa2de0` (C10.7f): host-only origin (full in title and evidence line), grammar links, one row, `--size-chain-box` 88 px. That commit carries the C10.7e message by mistake (the message file was stale); pushed history is not rewritten, so this row and C10.7g's Notes record it |
| 7 | Major | "Include real example values" against SPEC A7's "Include observed values"; "No value needed withholding", "(option off)" (A) | Export | Fixed `dd96183` (C10.7g) |
| 8 | Major | Export origins without counts; formats set in mono (A) | Export | Fixed `d5b0f41` (C10.7h): "N endpoints · M requests" under each origin |
| 9 | Major | Withheld path values ("[REDACTED]", "REDACTED-1") plain text in the 30 px title, rows and lists (2nd major, A minor) | title, sidebar, Overview, Evidence | Fixed `b42df9b` (C10.7i): drawn with the Withheld mark; `Withheld` takes a typed label |
| 10 | Major | Open Key looked disabled: hover fill (0,3,0) beat the open state (0,2,0) under the pointer, measured at 0, 100 and 600 ms (2nd; A thought capture timing) | title bar | Fixed `0938ef8` (C10.7j) |
| 11 | Minor | "Proxy-Authorization" wrapped to a 47 px row (A, 2nd) | Headers, Parameters | Fixed `6e4c464` (C10.7k): names nowrap |
| 12 | Major (product gap) | SPEC §5.3's second export opt-in, original secret values, is not in the dialog (A) | Export | Deferred, outside polish: a feature never built and not recorded as deferred before. Raised for C11 / the owner |
| 13 | Major (2nd) | Corner registration marks barely show (ink-2 over the ink frame) | raised surfaces | Deferred: identical to the handoff prototype (`.reg > i.rm`: 8 px, ink-2, at −1 px over an ink frame). Changing it overrides the handoff; needs a design decision |
| 14 | Major (2nd) | Palette and serif recall Claude.ai | all | Deferred: the tokens are the handoff's; a palette change is a redesign, not polish |
| 15 | Minor (2nd) | Sidebar EV column marks read as typed "--" and "—" without a word | sidebar | Deferred: S03a draws the same column; the header "EV" and the Key strip name it |
| 16 | Minor (A) | Primary Export button has no keyboard hint (S04a "Ctrl ↵") | Export | Deferred: there is no such shortcut; adding one is a feature |
| 17 | Minor (A) | Table rows holding a redaction bar measure 33 px, not 30 | Parameters, Headers | Deferred to C11 polish backlog: A's estimate of the cause is the bar plus cell padding; not measured further in this round |
| 18 | Minor (A) | FIRST (find number) column stays at 1024; M01 hides it | Parameters, Headers | Deferred to C11 polish backlog: a compact rule per table |
| 19 | Minor (A) | Key strip hint "Ctrl L opens the Key" (S03a: "Ctrl L hides"); status truncates at 1024 | Key strip | Deferred: the app's Ctrl L opens the popover; the board's wording is for another behaviour |
| 20 | Minor (A) | Evidence tab legend orphans "Grouping:"; captions touch code blocks | Evidence | Deferred to C11 polish backlog |
| 21 | Minor (A) | No-endpoints screen drops the sidebar (S06c keeps it) | no endpoints | Deferred: layout feature |
| 22 | Minor (A) | Request tab lacks S03d's ORIGINAL URL line and the hold hint | Request | Deferred: feature |
| 23 | Polish (A) | Selected sidebar row has no 2 px accent edge | sidebar | Deferred to C11 polish backlog |
| 24 | Polish (A) | Overview's TEMPLATE block repeats the first claim | Overview | Deferred: it is the reconstruction's resting state (ADR-0034) |
| 25 | Minor (2nd) | Native selects; switch beside a checkbox for paired opt-ins; theme icon unframed | sidebar, Export, title bar | Deferred to C11 polish backlog (selects, theme icon frame); the switch beside a checkbox follows S04a, which draws both |
| 26 | Minor (2nd) | Empty screen's demo shows a second "Drop a .har file here" box | empty | Kept: the demo draws the app's own drop area as the drag's target; it is aria-hidden and inside its frame |
| 27 | Advisory (B) | Detector findings listed under Method | — | False positives or by design, as noted |

No finding above minor remains open, except the three deferred majors (12, 13, 14), each
outside a polish pass for the reason given.

## Independent review (second opinion)

Asked with the brief and the Explorer, import, Export dialog and Key shots in both themes.

**"Is there anything here you have seen in another app?"** The palette and serif recall
Claude.ai (14, deferred); the empty screen is the familiar import hero with an illustration
(kept); the readout strip resembles a dashboard stat row and its stretched status bar read as
progress (4, fixed); the chain boxes looked like metadata cards (6, fixed: joined by grammar
links); "Section of the capture" reads as a bar chart. Borrowed and right: kbd hints in buttons,
numbered tabs, the docked Key strip.

**"What still looks unfinished?"** The grammar at its smallest sizes (15, deferred); corner
marks (13, deferred); withheld text in the title (9, fixed); spec ids in copy (5, fixed); off-
system controls (10, fixed for the Key; 25 deferred); layout faults on Headers, Evidence and the
chain (11 fixed, 20 deferred, 6 fixed); truncation at 1024 (6 fixed for the chain, 18
deferred).

Applied: its top two changes in part (withheld drawn as withheld, the Key's open state, the
chain, the status strip, the copy). Not applied: moving the corner marks and changing the
palette, both of which override the handoff.

## Final screenshots

`docs/screenshots/`: the Explorer light and dark (1280), the Export dialog (light, 1280), the
open Key (dark, 1280), Parameters at 1024 (light), and the line grammar at 4×.

## Addendum: gate G6 (C10.G, C10.8)

The first G6 sign-off answered "finished: no". C10.8 fixed its defects and changed these rows:

- #13 corner marks: now 2 px inside the frame, visible in both themes (ADR-0037).
- #15 sidebar EV marks: now an upright 18 px mark in the 24 px column (ADR-0037).
- #18 FIRST column at 1024: hidden below 1280, as M01 draws it (C10.8a).
- #25 switch beside a checkbox: both Export opt-ins are checkboxes (C10.8c). Native selects
  and the theme icon frame stay in the C11 backlog.
- New: 1/1 presence pie drawn as the count alone (ADR-0037); title breaks between segments;
  Overview counts in one column; the template note's gap; "Responses 200 ×3"; the Key strip
  status at 1024.

Every other open row keeps the reason given above.
