# ADR-0008 UI state and window chrome

Status: accepted, 2026-12-01 (C1.4). Decision D8. Window chrome superseded by ADR-0030.

## Context
How is UI state held, and what window frame does the desktop app use? §6.5 requires a responsive,
keyboard-usable UI; I2 keeps raw values out of the UI; the custom title bar is safe-to-cut item 3.
Facts (checked, context7): React's `useSyncExternalStore` needs `getSnapshot` to return a cached
immutable snapshot (react.dev); a Tauri custom title bar needs `decorations: false`,
`data-tauri-drag-region` and the permissions `core:window:allow-start-dragging`, `-minimize`,
`-toggle-maximize`, `-close` (tauri.app). Not checked: Windows 11 snap layouts with a custom bar.

## Options
A. Starting position: a small store of Safe view-models, replies tagged with session id; a custom
   title bar with a tested fallback to native.
B. A hand-written store via `useSyncExternalStore`; native frame by default, custom bar only if a
   desktop check passes.
C. Zustand or Redux Toolkit. D. Context + `useReducer`.

## Decision
B. Changed from the starting position on chrome: native frame by default.

## Because
Simplicity and no new dependency: the store is a few dozen lines over a React API; C adds a
package for selectors we can memoize; D re-renders the tree on every progress message. Native
chrome is correct by default (snap, UI Automation, keyboard); the custom bar is polish, the
lowest priority, so it must earn its place.

## What the second opinion argued and how you answered it
It agreed with changes. Session ids alone let a slow `detail` reply for endpoint A land under B:
a reply is applied only if its session is current and its `requestId` is the latest for that
request kind and target. A reveal in the store would persist and leak into tools: revealed values
live only in the reveal component's state, cleared on selection or session change, with a canary
test. Snapshots are immutable, derived data uses memoized selectors, progress updates are
throttled to one per animation frame. Shipping the bar needs the four window permissions, so T14
and the capability test must be amended first. Cutting the bar now was declined: cuts are for
overruns (CLAUDE.md), and the C8.5 desktop check decides.

## Consequences
- C9.1 builds the store; C8.5 builds the bar behind a config switch and runs the windows-mcp check
  (UI Automation names, keyboard, snap, drag, double-click maximize).

## Revisit when
The store grows past about five slices, or the C8.5 desktop check passes or fails.
