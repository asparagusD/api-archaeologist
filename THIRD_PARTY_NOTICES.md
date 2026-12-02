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
| reselect | 5.3.0 | MIT | Base UI dependency |
| @tanstack/react-virtual, @tanstack/virtual-core | 3.14.26, 3.19.11 | MIT | Virtualized endpoint list, Evidence list and code viewer |

The list is every package `npm ls --omit=dev --all` reports (C11.3, 2026-12-03), less
`@types/react` (types only, nothing ships) and the optional `date-fns` peers of Base UI (not
installed).

## Rust crates compiled into the desktop app

Every crate reachable from `src-tauri` through normal (not build or dev) dependencies on
`x86_64-pc-windows-msvc`, proc-macro crates excluded since they run only at compile time:
177 crates from `cargo metadata --locked --filter-platform x86_64-pc-windows-msvc` (C11.3,
2026-12-03), grouped by the licence each crate declares (`/` in older manifests read as OR).
Every expression allows binary distribution with notice. MPL-2.0 (cssparser, selectors,
dtoa-short, option-ext) is file-level copyleft and only asks that their source stays available,
which crates.io provides; they are unmodified. `tauri-plugin-fs` is linked as a library of the
dialog plugin; it is not registered as a plugin and no capability grants it.

| Licence | Crates | Crate and version |
|---|---|---|
| MIT OR Apache-2.0 | 91 | anyhow 1.0.104, base64 0.23.1, bitflags 2.13.2, bs58 0.5.1, camino 1.2.6, cargo-platform 0.1.9, cfg-if 1.0.5, chrono 0.4.45, cookie 0.18.2, crossbeam-channel 0.5.17, crossbeam-utils 0.8.23, deranged 0.5.9, dirs 7.0.0, dirs-sys 0.5.0, dtoa 1.0.11, dyn-clone 1.0.20, erased-serde 0.4.11, form_urlencoded 1.2.2, getrandom 0.3.4, getrandom 0.4.3, glob 0.3.4, hashbrown 0.12.3, hashbrown 0.17.1, heck 0.5.0, hex 0.4.3, html5ever 0.39.0, http 1.5.0, idna 1.1.0, itoa 1.0.19, json-patch 4.2.0, jsonptr 0.7.1, keyboard-types 0.8.3, libc 0.2.191, lock_api 0.4.14, log 0.4.35, markup5ever 0.39.0, mime 0.3.18, num-conv 0.2.2, num-traits 0.2.19, once_cell 1.21.4, parking_lot 0.12.5, parking_lot_core 0.9.12, percent-encoding 2.3.2, powerfmt 0.2.1, proc-macro2 1.0.107, quote 1.0.47, ref-cast 1.0.27, regex 1.13.1, regex-automata 0.4.18, regex-syntax 0.8.11, scopeguard 1.2.0, semver 1.0.28, serde 1.0.229, serde-untagged 0.1.9, serde_core 1.0.229, serde_json 1.0.154, serde_spanned 1.1.3, serde_with 3.24.0, serialize-to-javascript 0.1.2, servo_arc 0.4.3, siphasher 1.0.4, smallvec 1.16.5, socket2 0.6.5, softbuffer 0.4.8, stable_deref_trait 1.2.1, string_cache 0.9.0, tendril 0.5.1, thiserror 2.0.21, time 0.3.55, time-core 0.1.9, toml 1.2.1+spec-1.1.0, toml_datetime 1.1.3+spec-1.1.0, toml_parser 1.1.5+spec-1.1.0, toml_writer 1.2.0+spec-1.1.0, tray-icon 0.25.1, typeid 1.0.3, unicode-segmentation 1.13.3, url 2.5.8, web-time 1.1.0, web_atoms 0.2.6, windows 0.62.2, windows-collections 0.3.2, windows-core 0.62.2, windows-future 0.3.2, windows-link 0.2.1, windows-numerics 0.3.1, windows-result 0.4.1, windows-strings 0.5.1, windows-sys 0.61.2, windows-threading 0.2.1, windows-version 0.1.7 |
| MIT | 25 | bytes 1.12.1, cargo_metadata 0.19.2, cfb 0.14.0, derive_more 2.1.1, dom_query 0.28.0, infer 0.22.0, mio 1.2.5, new_debug_unreachable 1.0.6, phf 0.13.1, phf_shared 0.13.1, plist 1.10.4, precomputed-hash 0.1.1, quick-xml 0.42.0, rfd 0.17.2, schemars 0.8.22, schemars 0.9.0, schemars 1.2.3, tokio 1.54.1, tracing 0.1.44, tracing-core 0.1.36, urlpattern 0.6.0, webview2-com 0.39.1, webview2-com-sys 0.39.1, winnow 1.0.5, zmij 1.0.23 |
| Apache-2.0 OR MIT | 22 | bit-set 0.8.0, bit-vec 0.8.0, ctor 1.0.14, equivalent 1.0.3, fnv 1.0.7, idna_adapter 1.2.2, indexmap 1.9.3, indexmap 2.14.2, muda 0.20.0, pin-project-lite 0.2.17, rustc-hash 2.1.3, tauri 2.12.6, tauri-plugin-dialog 2.8.4, tauri-plugin-fs 2.7.1, tauri-runtime 2.12.3, tauri-runtime-wry 2.12.4, tauri-utils 2.10.3, utf8_iter 1.1.0, utf_types 1.0.0, uuid 1.29.2, window-vibrancy 0.8.1, wry 0.57.2 |
| Unicode-3.0 | 15 | icu_collections 2.4.0, icu_locale_core 2.4.0, icu_normalizer 2.4.0, icu_normalizer_data 2.4.0, icu_properties 2.4.0, icu_properties_data 2.4.0, icu_provider 2.4.0, litemap 0.8.3, potential_utf 0.1.6, tinystr 0.8.5, writeable 0.6.4, yoke 0.8.4, zerofrom 0.1.8, zerotrie 0.2.5, zerovec 0.11.9 |
| Unlicense OR MIT | 9 | aho-corasick 1.1.5, jiff 0.2.46, jiff-core 0.1.8, jiff-tzdb 0.1.10, jiff-tzdb-platform 0.1.3, memchr 2.8.3, same-file 1.0.6, walkdir 2.5.0, winapi-util 0.1.11 |
| MPL-2.0 | 4 | cssparser 0.37.0, dtoa-short 0.3.5, option-ext 0.2.0, selectors 0.38.0 |
| BSD-3-Clause | 2 | alloc-no-stdlib 3.0.0, alloc-stdlib 0.3.0 |
| (MIT OR Apache-2.0) AND Unicode-3.0 | 1 | unicode-ident 1.0.27 |
| Apache-2.0 | 1 | tao 0.37.2 |
| Apache-2.0 AND MIT | 1 | dpi 0.1.2 |
| BSD-3-Clause AND MIT | 1 | brotli 9.1.3 |
| BSD-3-Clause OR MIT | 1 | brotli-decompressor 6.3.2 |
| CC0-1.0 OR MIT-0 OR Apache-2.0 | 1 | dunce 1.0.5 |
| MIT OR Apache-2.0 OR Zlib | 1 | raw-window-handle 0.6.2 |
| Zlib | 1 | foldhash 0.2.0 |
| Zlib OR Apache-2.0 OR MIT | 1 | tinyvec 1.13.3 |
