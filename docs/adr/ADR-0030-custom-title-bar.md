# ADR-0030: The custom title bar ships, behind one switch

Status: accepted, 2026-12-02 (C8.5). Supersedes ADR-0008's native-frame default. Not verified on Windows 10 or with Narrator (TEST_REPORT); either failing means `decorations: true`.

## Context

Pending the C8.5 desktop check. Checked: API and
permission names in @tauri-apps/api 2.12.5 and its schema; Tauri docs (context7).

## Options

1. Custom bar: `decorations: false`, buttons and drag through the platform port, eight explicit
   permissions; the UI asks `isDecorated` and otherwise shows a plain bar.
2. Native frame with the plain bar under it. 3. `data-tauri-drag-region` and `core:window:default`.

## Decision

Option 1. `decorations` in tauri.conf.json is the one switch: `true` restores the native frame
and the UI follows unchanged; the browser build shows the plain bar.

## Because

- The Windows 11 check passed: drag, double-click maximize/restore, edge and corner resize,
  minimum clamp, mouse and keyboard minimize/maximize/close, Alt+Space system menu, Alt+F4,
  Win+Up/Down, Win+Z snap layouts, both themes, forced colours; UI Automation names each
  window button with the Button role.
- Trade-off accepted: Windows 11 shows no snap flyout on maximize hover (Win+Z still does).
- Security: only the eight calls the bar makes, never a default set (option 3 grants one); the
  UI imports nothing from Tauri (layer rule 2).

## What the second opinion argued and how you answered it

Agree with changes. Windows 10 and Narrator were not run (no Windows 10 machine; Narrator's
speech cannot be read back): recorded as not verified in docs/TEST_REPORT.md, and either one
failing means `decorations: true`. `core:event:allow-listen` is not scoped to event names, so
a test fails if Rust ever emits. `[tabindex='-1']` no longer blocks drag. Alt+Space, Alt+F4,
Win+arrows and forced colours were checked; forced colours had erased the grammar, now fixed.

## Consequences

- Hidden native caption buttons show in windows-mcp's tree, not in UIA's Control view.
- The 1024 × 640 minimum includes the invisible resize border: the page gets 1008 × 631.

## Revisit when

Narrator or Windows 10 fails (C11), or an update breaks drag, resize or snap: set it `true`.
