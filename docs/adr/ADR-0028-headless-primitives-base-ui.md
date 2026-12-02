# ADR-0028 Base UI for headless primitives

Status: accepted, 2026-12-02 (C8.3b).

## Context
Which headless library gives tabs, switch, checkbox, a one-of-many segmented control, tooltip
(400 ms, neighbours instant), popover, modal dialog (trap, restore, Escape) and toast, styled
only by our tokens, under `style-src 'self'` with no nonce? Checked (context7, /mui/base-ui):
only ScrollArea and Select inject `<style>`, removed by `<CSPProvider disableStyleElements>`;
Tooltip.Provider groups delays; Dialog traps and returns focus; it ships Toast. npm:
`@base-ui/react` 1.9.0, MIT, 2026-10-09 (54 days old); deps @base-ui/utils 0.5.0,
@floating-ui/react-dom 2.1.9 (+ dom, core, utils), use-sync-external-store 1.7.0, @babel/runtime,
all MIT and older than two weeks; date-fns peers optional (date pickers only).
react-aria-components 1.22.1 is Apache-2.0 and larger. Radix's scroll lock injects `<style>`
(react-style-singleton; not checked here).

## Options
A. Base UI. B. React Aria Components. C. Radix primitives. D. Hand-rolled.

## Decision
A, imported per component, inside `src/ui/primitives` only.

## Because
One MIT package covers every part with data attributes we style directly, and the CSP risk is
named and switchable. B is the strongest alternative (mature focus handling) at greater size
and with i18n we do not need. C would break the CSP in dialogs. D re-implements focus traps
and roving focus, the code most likely to be subtly wrong.

## What the second opinion argued and how you answered it
Agreed with changes. "Only ScrollArea and Select inject" was documentation, not a test:
measured in playwright on the lab, with no securitypolicyviolation and no `<style>` element
(C8.3c repeats it with a dialog open, so scroll lock runs). A future Select or ScrollArea could
silently break: a config test bans both, the barrel import, and Base UI outside the primitives,
and requires `CSPProvider disableStyleElements` at every entry. The segmented control is one
choice of a few, so it is a RadioGroup, not a pressed-button group. Loading states are ours.
Toast pausing on a hidden window is tested in C8.3c.

## Consequences
- Bundle cost is measured when the app first renders primitives (C9); the lab is not built.
- Arrow-key movement relies on layout, so it is checked in the browser, not in jsdom.

## Revisit when
Base UI drops a part we use, a used part injects styles, or the measured size is out of budget.
