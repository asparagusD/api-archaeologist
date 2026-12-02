# Third-party notices

Software and fonts that ship inside API Archaeologist. Build-only and test-only tools are not
listed unless part of them ends up in the app. Full licence texts for the fonts ship with the
app in `public/licenses/` (copied to the build output).

## Fonts

All three are under the **SIL Open Font License 1.1**. They ship as the upstream woff2 files,
unmodified and not subset (sha256 pinned in `tests/config/fonts.test.ts`), so the Reserved Font
Names are kept as published.

| Family | Version | Files | Source | Reserved Font Name | Licence text |
|---|---|---|---|---|---|
| IBM Plex Sans | 1.1.0 (`@ibm/plex-sans@1.1.0`, 2024-11-13) | Regular, Medium, SemiBold | <https://github.com/IBM/plex> | "Plex" (© 2017 IBM Corp.) | `public/licenses/IBM-Plex-Sans-OFL.txt` |
| JetBrains Mono | 2.304 (2023-01-14) | Regular, Medium, Bold, Italic, Bold Italic | <https://github.com/JetBrains/JetBrainsMono> | none | `public/licenses/JetBrains-Mono-OFL.txt` |
| Source Serif 4 | 4.005 (`4.005R`, 2023-01-20) | Variable Roman (wght 200–900, opsz 8–60) | <https://github.com/adobe-fonts/source-serif> | "Source" (© 2014–2023 Adobe) | `public/licenses/Source-Serif-4-OFL.md` |

The newest IBM Plex Sans release (1.3.6, 2026-11-18) was under two weeks old when the fonts
were vendored (CLAUDE.md constraint 8), so 1.1.0 was taken.

## Code bundled into the app

| Package | Version | Licence | What ships |
|---|---|---|---|
| Tailwind CSS | 4.3.5 | MIT | Preflight and generated utilities in the built CSS, which keeps Tailwind's licence banner |
| react, react-dom | 19.3.1 | MIT | UI runtime |
| scheduler | 0.28.0 | MIT | react-dom dependency |
| yaml | 2.9.1 | ISC | OpenAPI YAML export (ADR-0020) |
| @tauri-apps/api | 2.12.5 | Apache-2.0 OR MIT | Desktop bridge (`src/platform/tauri.ts`) |
| @base-ui/react | 1.9.0 | MIT | Headless primitives (ADR-0028), with @base-ui/utils 0.5.0 |
| @floating-ui/react-dom, dom, core, utils | 2.1.9, 1.8.0, 1.8.0, 0.2.12 | MIT | Positioning for popovers and tooltips (Base UI dependency) |
| use-sync-external-store | 1.7.0 | MIT | Base UI dependency |
| @babel/runtime | 7.29.14 | MIT | Base UI helper dependency |

The Rust side (Tauri, the dialog plugin and their crates) and a full transitive audit are
covered by the release audit (C11.6b).
