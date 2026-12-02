# Design handoff: Stratum

Exports and links from the Claude Design chunk (CD1). Images here are captures of the
prototypes; the canvas is the editable source.

| Subchunk | What | Where |
|---|---|---|
| CD1.0 | Reference sheet (canvas) | <https://claude.ai/artifact/HwuWrzic7pVa86d3FFopBY> |
| CD1.1 | Three directions (canvas: A, B, C at 1280x800 with notes) | <https://claude.ai/artifact/7pjFwNKnYFAboELRi7pUTR> |
| CD1.1 | A · Survey sheet | `cd1-1-a-survey-sheet.png`, source `design/prototypes/a-survey-sheet.html` |
| CD1.1 | B · Night trench | `cd1-1-b-night-trench.png`, source `design/prototypes/b-night-trench.html` |
| CD1.1 | C · Section | `cd1-1-c-section.png`, source `design/prototypes/c-section.html` |
| CD1.2 | Stratum system: tokens, components, every screen and state, both themes, minimum window (canvas, 8 pages, 66 artboards, flow pages clickable) | <https://claude.ai/artifact/JQyGyGhidKLkMkPhCG8S3U> |
| CD1.3 | Details (craft at large scale, with measurements) and Motion (storyboards) | <https://claude.ai/artifact/6eLzQQxDRsjuQxRNGZd6Ph> |
| CD1.3 | Captures, section crops and the 4x zoom inspection crops (`zoom-*.png`) | `cd1-3/`, source `design/prototypes/stratum/details.py` |
| CD1.4 | Critique board: squint tests, both critiques, what was fixed | <https://claude.ai/artifact/4S16nMTn4zCroUVcPe3QsR> |
| CD1.4 | Squint captures before and after (light, dark) | `cd1-4/` |
| CD1.5 | Handoff summary: tokens, fonts, components, screens, storyboards, chunk mapping, gaps | `design/HANDOFF_SUMMARY.md` |
| CD1.5 | Exported prototype: every artboard in one HTML file, flow links work in-page | `stratum-prototype.html`, source `design/prototypes/stratum/export.py` |
| CD1.5 | One image per artboard, `<screen>-<theme>-<width>.png` (79, final) | `design/screens/` |
| CD1.2 | Captures of every artboard (`<artboard>.png`, `<artboard>-dark.png`) and the keyboard-focus check | `cd1-2/`, source `design/prototypes/stratum/` (`python build.py` regenerates) |

The canvases are private Claude artifacts: only their owner can open them until shared.
The prototypes are static HTML copies of the canvas artboards (the canvas runtime line
removed), captured with playwright at 1280x800 from a local server. They load Google
Fonts for the study only; the app bundles its fonts (CLAUDE.md constraint 5). All data
shown is synthetic (`api.example.test`).
