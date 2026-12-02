# Design critique, round 1 (C8.7)

Scope: the primitives (lab pages Tokens, Grammar and data, Controls, Overlays, Motion) and the
window shell (lab #shell, the app page), compared with the handoff artboards C01, C02, C03,
D01, S03a, S07 and M01. Polish only: no new features.

## Method

- `npm run shots` (50 files, both themes, 1280×800 and 1024×640, 4× details); every image
  looked at, then each lab page and the shell put beside its artboard.
- Deviations measured on the live page with the Playwright MCP server (computed sizes, gaps,
  colours), not estimated from images.
- Impeccable critique and audit done in this thread against design-language, DESIGN.md and
  the handoff (Impeccable's own critique flow would ask questions; CLAUDE.md says never to
  stop and ask). Impeccable's detector (`impeccable detect --json src/ui src/styles src/lab`):
  no findings, before and after the fixes.
- design-taste-frontend anti-patterns checked: no violet, no decorative gradient, no glass or
  shadow, one primary per view, one radius scale (2/0), at most two boxes deep, headings name
  things, buttons are a verb and an object. Nothing failed.
- Independent review: the second-opinion subagent got the brief and four shots (Controls and
  the shell, both themes). Its first pass saw older C8.5 shots because the harness folder is
  git-ignored; it re-read the current shots by path. Its points are marked "2nd" below.

## Findings, by severity

| # | Severity | Finding (measured) | Where | Outcome |
|---|---|---|---|---|
| 1 | Major | Bottom strip 54 px tall at 1024×640 (status wrapped to a second row); 33 px at 1280. Handoff C03/M01: one 32 px row. (2nd) | shell | Fixed `8a1da27` (C8.7a): one row, exactly 32 px; status truncates with an ellipsis, full text in its title and its live region |
| 2 | Major | Key button ink-filled whenever the strip shows, i.e. always: the heaviest mark in the bar in both themes, outweighing Export. S03a/S07 draw it outlined; C01's fill is the open popover. (2nd, top fix) | title bar | Fixed `4fefe60` (C8.7b): a disclosure (`aria-expanded`, `aria-controls`), outlined |
| 3 | Major | Label to keyboard hint 2 px in the lab ("Export\|Ctrl E"), about 5 px in the title bar only thanks to a space in the markup. S07: about 8 px. | Button | Fixed `42ea6c0` (C8.7c): `.btn-label` flex gap 8 px, old 2 px kbd margin removed |
| 4 | Moderate | Theme icon: three horizontal strokes in a half circle read as the withheld hatch at 14 px, next to the Key. S07/C01 draw a half-filled disc. | Icon | Fixed `1ba13a9` (C8.7d): ◑, solid half under a 1 px circle |
| 5 | Moderate | App mark an outline box with one stepped stroke at 14 px; D01's section mark has a filled base layer and a cut, on a 16 px grid. | title bar | Fixed `93ef94b` (C8.7e): drawn pixel for pixel from D01's 16 px grid, 16 px, crisp edges |
| 6 | Moderate | Key showed "3/4" and announced "present in 3 of 4 samples": a count no capture produced, in the app (constraint 1). S03a: pie and words only. | Key strip | Fixed `19d60a9` (C8.7f): count-free 16 px sample pie, hidden from assistive technology; test added |
| 7 | Minor | Uncertain banner had a dotted top rule only; C02 and CRITIQUE-0 frame it in dots. | Banner | Fixed `7068274` (C8.7g): dotted frame on four sides, through `grammarClass` |
| 8 | Major (tooling) | After `npm run shots`, a running `npm run dev` served two copies of React (invalid hook call, blank lab): the harness rewrote the shared `node_modules/.vite`. | harness | Fixed `2ab7e99`: the harness has its own cache dir; a full run then left the dev page working |
| 9 | Moderate | Detail summary is a plain bordered card ("Requests / Status"); S03a uses labelled readout cells (REQUESTS, STATUS bar, MEAN HAR TIME). (2nd) | lab #shell sample | Deferred to C9.4 (overview header): the sample is a placeholder; building the readouts is feature work |
| 10 | Moderate | Sidebar has no column header (REQ · CLASSES · EV), no evidence column and no "Hidden: … Show" footer. (2nd) | lab #shell sample | Deferred to C9.3 (sidebar): feature work |
| 11 | Minor | Evidence chip draws the line twice (dashed frame and a "--" sample) and "5,000 requests" sits 4 px after it. (2nd) | lab #shell sample | Rejected for the chip: C03 and S03a draw evidence chips as a framed word with its sample line. The 4 px gap is the lab sample's markup; C9.4 lays out the evidence line |
| 12 | Minor | Search placeholder clipped ("Filter endpoint", "Filter enc") in the Controls lab. (2nd) | Controls lab | Deferred: the lab's state grid cells are narrower than the field's 280 px minimum; in the shell sidebar (280–480) the placeholder fits. Lab layout, not the primitive |
| 13 | Minor | Two tab styles on the Controls lab (numbered and plain). (2nd) | Controls lab | Deferred: the plain row is the `shortcuts={false}` variant shown for completeness; every screen uses numbered tabs (handoff). Revisit if C9 never uses the plain variant |
| 14 | Minor | Tab focus ring crosses the tab rule. (2nd) | Tabs | Rejected: the 4 px tab offset is the handoff's (C01 draws the ring over the rule) |
| 15 | Minor | Dark secondary/ghost hover and active "turn near-white". (2nd) | Button, dark | Rejected after measuring: dark hover is `--sunken` (OKLCH L 18.6 %) behind a light `--ink` edge; the light edge read as a fill in the downscaled image |
| 16 | Minor | Dark primary reads pastel salmon. (2nd) | Button, dark | Rejected: `--accent` dark is the handoff's `#E0704F` (token test), with dark text at AA contrast |
| 17 | Polish | Error banner's top rule looks ink in the light shot. | Banner | Rejected after measuring: it is `--s5` madder (OKLCH 39.1 % 0.1245 17.88), as C02 specifies |
| 18 | Polish | Readout frame's corner marks are faint at 2560 wide. | lab #shell sample | Deferred to C9.4 with the readouts (finding 9) |
| 19 | Polish | Key heading in the strip is 15 px; DESIGN.md lists "display small 20" for the Key heading. | Key strip | Deferred: S03a draws the strip heading at about 15 px; 20 is the Key popover/page heading (S05). DESIGN.md to say so in C9 |
| 20 | Polish | Lab pages request `/favicon.ico` (404 in the console). | lab | Deferred: lab only; the app build has its icon from Tauri |

## Measurements after the fixes (Playwright, 1280×800 and 1024×640)

- Title bar 36 px; buttons 28 px; gaps between buttons 8 px; label to hint 8 px (CSS gap).
- Bottom strip 32 px at 1024 and 1280, one row; sidebar 320 (280 at 1024), rows 30 px.
- Detector: no findings. `npm run verify` green after every fix; shots re-taken after each.

## Second opinion: what it had seen elsewhere

Zed's status bar (one fixed row that never wraps): adopted in fix 1. Technical-drawing title
blocks and Figma's properties panel (labelled cells, not cards) and the Chrome DevTools Network
panel (column headers over dense numbers): noted for C9.3 and C9.4 (findings 9 and 10).
