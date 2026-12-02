# Design brief

Saved verbatim in C8.1 from the chunk brief.

> API Archaeologist is a precise instrument for reading captured API traffic honestly: a
> museum catalogue crossed with a tool like Linear or Zed. One rule, the line grammar, runs
> through every component: solid = observed, dashed = inferred, hatched = withheld, dotted =
> uncertain; it is never decoration, and a key is always one click away. Supporting devices: a
> presence pie (k of n samples) and a find number (№ 0142) for each captured request. Colour
> comes from soil charts: warm chalk-white and warm near-black ink in the light theme, deep
> umber charcoal in the dark theme, one signal accent, semantic colour only for status. Three
> type roles: a data monospace with tabular figures, a UI sans with character, at most one
> display face used sparingly; all bundled locally. Shape is machined: 2–3 px radius on
> controls, none on data surfaces, 1 px hairlines, corner registration marks instead of
> shadows. Dense: about 13 px UI text, 12 px data. Motion is calm and always shows real state.
> Not themed: no parchment, sepia, treasure maps or tools of the trade. Never: gradients,
> glass, glow, nested cards, pills everywhere, emoji icons, rainbow method badges, decorative
> dashes.

## Handoff

The Claude Design handoff exists: [`design/HANDOFF_SUMMARY.md`](../../design/HANDOFF_SUMMARY.md).
Its tokens, components and motion take precedence over this brief. Order of precedence: SPEC
and SPEC_AMENDMENTS, then the handoff, then this brief. Where the handoff is silent it says
**not specified** and names the assumption the build makes; the build marks those gaps rather
than inventing values.

Where the handoff narrows the brief (handoff values):

- Radius is 2 px on controls (the brief allows 2–3 px); 0 on data surfaces.
- The line grammar is drawn with CSS gradients (dashes, dots, hatch), because Chromium's
  `dashed` and `dotted` borders do not keep the exact patterns. *Our reading:* the brief's
  "never gradients" bans gradient shading, not these line-drawing gradients.
- The presence pie is full only at k = n (at most 94% otherwise) and gets a dotted ring for
  one sample (since ADR-0037: no pie at n ≤ 1, only the count). *From REFERENCES.md (EVE), not the handoff:* it appears only where the whole is
  real.
- The find number is padded to the capture's largest find number, at least 4 digits, so
  `№ 0142` is the 4-digit case.
- The key is a docked 32 px strip (Ctrl L hides it) plus a popover and a reference page.
- Dark theme only: buttons carry a 1 px top inner highlight; there are still no shadows.
- Further spec-over-brief deviations are listed in [SYSTEM.md](SYSTEM.md) ("Where the screens
  follow the spec over the brief").

Related: [PRODUCT.md](../../PRODUCT.md) and [DESIGN.md](../../DESIGN.md) (Impeccable context),
[DIRECTION.md](DIRECTION.md), [SYSTEM.md](SYSTEM.md), [MOTION.md](MOTION.md),
[REFERENCES.md](REFERENCES.md).
