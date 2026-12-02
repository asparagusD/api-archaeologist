# ADR-0027 The theme preference is the one stored value

Status: accepted, 2026-12-02 (C8.2b). Amends THREAT_MODEL T10's mitigation.

## Context
How is the theme (system, light, dark) remembered, when the C8.2 brief asks for localStorage
inside try/catch, applied before first paint, and the lint config bans every storage API
(THREAT_MODEL T10)? Checked: SPEC §5.1 forbids storing HAR contents outside memory; it says
nothing about preferences. T10 adds "no localStorage, IndexedDB or cache API in src/".
ADR-0026 already decided an external `public/theme-init.js` applies the choice before paint.

## Options
A. A narrow exception: localStorage only in `src/ui/theme.ts`, its test and
   `public/theme-init.js`; one key `stratum.theme`; values `light` or `dark`; tests pin it.
B. No persistence: system on every launch (fails the brief).
C. A Tauri settings file in app data: a new command, file write and capability, a browser
   fallback, and an asynchronous read before paint (a flash).
D. Lift the ban everywhere and rely on review.

## Decision
A.

## Because
The preference is not capture data, so §5.1 holds. A keeps every other storage API and every
other file under the ban, and the before-paint read is synchronous. C costs a native write path
and still flashes for one cosmetic value. D throws away a guard that protects capture data.

## What the second opinion argued and how you answered it
Agreed with changes. An override could drop the other bans: it copies the full lists minus
localStorage, and a test lints fetch, eval and sessionStorage under the theme paths and expects
errors. A static "literal write" check cannot pass: replaced by a typed `StoredTheme` value,
exactly one `setItem` with `THEME_KEY`, and behaviour tests. The key is duplicated in
theme-init.js: a test checks both. Computed access (`window["local" + "Storage"]`) escapes a
text scan: accepted residual risk, as for the other bans. Storage is per origin (dev server,
browser build, packaged app keep separate values): expected, documented here.

## Consequences
- `tests/config/storage.test.ts` fails if a storage API appears in any other file in `src/` or
  `public/`, or if the write or key changes shape.
- THREAT_MODEL T10 names this one exception.

## Revisit when
A second preference needs storing (then consider C), or WebView2 storage must be ruled out.
