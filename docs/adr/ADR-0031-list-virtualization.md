# ADR-0031 List virtualization

Status: accepted, 2026-12-02 (C9.3).

## Context
How should the UI virtualize long lists: the endpoint list now (C9.3), the Evidence entry list
and the code viewer's lines later (C9.6, C9.7)? Rows are fixed height (30, dense 26). The C9.3
brief asks for "a maintained library; check licence and age". Facts (checked): npm registry,
@tanstack/react-virtual 3.14.26 and its one dependency @tanstack/virtual-core 3.19.11, both MIT,
published 2026-11-03 (29 days old; 3.14.27-3.14.31 are 2-12 days old); context7 /tanstack/virtual
(current docs): useVirtualizer, getVirtualItems, getTotalSize, scrollToIndex, rangeExtractor;
the shipped dist files contain no network API, eval or new Function (now a committed test);
npm audit of runtime dependencies: 0. Not checked: CSP in WebView2 with the list rendered (C9.9
desktop check).

## Options
A. A hand-written fixed-row virtualizer (visible range from scrollTop, ~80 lines).
B. @tanstack/react-virtual 3.14.26, pinned exactly with virtual-core 3.19.11.
C. react-window (not checked). D. No virtualization (render every row; content-visibility).

## Decision
B.

## Because
The brief's wording decides it, and B costs little: MIT, one exact dependency, no network code,
maintained. A was technically viable with fixed rows (ADR-0008 preferred a few dozen lines over a
package), and is the fallback. D keeps thousands of nodes and misses the 50 ms filter target.

## What the second opinion argued and how you answered it
Agree with changes. A library buys little for fixed rows and adds a fast-moving release line:
accepted as a cost, and the ADR says the brief decides. Focus loss when the active row scrolls
out: the listbox keeps focus with aria-activedescendant, rangeExtractor keeps the active row
mounted, options carry aria-setsize and aria-posinset from the real total. Transform collisions
with FLIP: rows are placed with `top`, leaving transform to motion. Density change: the row height
is read from the --size-row token and the virtualizer is keyed on it. Unpinned transitive package:
the test pins virtual-core too. Paging placeholders, Jump to № and long code lines are open
items for C9.6/C9.7 (below). Native scroll element only, no Base UI ScrollArea (ADR-0028).

## Consequences
- tests/config/dependencies.test.ts pins both packages and scans their dist for banned APIs.
- Evidence paging (C9.7): placeholders never show an invented find number; page fetches follow
  the visible range; Jump to № scrolls, then fetches; replies pass the ADR-0008 stale-reply rule.

## Revisit when
The dependency causes a test, CSP or bundle problem; or every list stays fixed-height with no
variable rows, in which case A replaces it; or the code viewer needs long-line handling (C9.6).
