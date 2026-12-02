# ADR-0026 Tokens as CSS variables, Tailwind v4 mapped to them, themes by light-dark()

Status: accepted, 2026-12-02 (C8.2).

## Context
How are Stratum's tokens and the system/light/dark themes held, given the C8.2 brief (Tailwind
CSS v4, OKLCH, theme stored in localStorage and applied before first paint, tokens only in
components) and the strict CSP (`script-src 'self'`, `style-src 'self'`, also in dev)?
Checked: context7 (/tailwindlabs/tailwindcss.com, v4): `@theme { --*: initial; }` removes every
default; `@theme inline` emits `var(--x)`; the `dark` variant can be redefined with
`@custom-variant`. `@tailwindcss/vite` 4.3.5 (2026-11-06, MIT) accepts Vite 8. WebView2 here is
158.0.4370.45; `light-dark()` needs Chromium 123 (not checked against a source). Measured with
playwright on the dev server: a stylesheet linked from `index.html` applies under the dev CSP
with no `<style>` tag and no violation.

## Options
A. `src/styles/tokens.css`: plain custom properties with the handoff names; each colour one
   `light-dark(oklch(...), oklch(...))`. Tailwind's defaults removed and mapped only to tokens.
   An external `public/theme-init.js` sets `data-theme` before paint.
B. As A, but dark values duplicated in a media block and a `[data-theme=dark]` block.
C. No Tailwind. D. Tailwind's default theme, extended.

## Decision
A, with the stylesheet linked from HTML (never imported from JS) and Tailwind's `dark:` variant
disabled, so themes come only from tokens.

## Because
One declaration per colour keeps the handoff the single source and a test can round-trip each
OKLCH value to its handoff hex. "System" needs no script: no attribute, CSS follows the OS
live. C ignores the brief; D leaves a default palette in reach, the template look we refuse.
B doubles every colour for an engine we do not target.

## What the second opinion argued and how you answered it
Agreed with changes. Dev styles might be blocked by the CSP: measured, linked CSS passes.
`dark:` would miss "system + OS dark": disabled. Non-colour themed values (scrim, dark-only
highlight) need explicit tokens: added. Spacing utilities must not read as Tailwind's 4 px
scale: named `p-sp-4`. theme-init accepts only `light` or `dark`. Native window flash before
the page loads: deferred to C8.5's desktop check, which owns the window.

## Consequences
- Components use tokens through Tailwind utilities or `var()`; a test rejects colour literals
  and px/ms values in CSS outside `tokens.css`.
- `index.html` and `lab.html` link `src/styles/index.css`; JS never imports CSS.
- Tailwind is a dev dependency (build time); nothing of it runs in the app.

## Revisit when
A target engine lacks `light-dark()`, or a themed value cannot be expressed as a colour.
