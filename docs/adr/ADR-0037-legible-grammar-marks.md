# ADR-0037: Three grammar marks redrawn where the handoff's were illegible

Status: accepted, 2026-12-03 (C10.8). Amends ADR-0022 (corner marks drawn inside the frame).

## Context

The first G6 sign-off (C10.G) could not read three marks drawn as the handoff draws them: the
12 px pie at 1/1 (a sunburst), the sidebar's 14 px evidence rule (a typed "--" or "—"), and
the corner marks (8 px ink-2 on the 1 px ink frame: they only lightened its corner).

## Options

- Pie at n = 1: (a) keep; (b) a wider gap; (c) the dotted ring alone; (d) the count alone.
- EV column: (a) keep; (b) a framed square; (c) a 28 px rule; (d) an upright rule, 24 px column.
- Corner marks: (a) keep; (b) outside the frame; (c) inside it, 2 px in; (d) a 2 px ink corner.

## Decision

Pie (d); EV column (d), `--size-rule-v` 18 px; corner marks (c), `--corner-inset: var(--sp-1)`.

## Because

Honest results first: with one sample in all there is no share to draw, and both (b) and (c)
can be misread (a sunburst; an empty ring as "absent", the reading of 0/n). Every pie keeps its
count. 1/2, 1/3 and 1/5 were rendered at 12 and 14 px at 1x: their wedges read as pies, so k = 1
of n > 1 keeps its wedge and dotted ring. An upright mark has no typed look-alike; (c) at 28 px
still read as "----" at 1x, and (b) looked like a checkbox. Inside the frame the marks show in
both themes (4x shots of the readouts) and cannot be clipped; outside, in-flow surfaces would
clip them; (d) breaks the 1 px hairline and the handoff's ink-2.

## What the second opinion argued and how you answered it

Agreed with changes. Pie: an empty ring reads as zero, so prefer the count alone: taken (d);
check 1/2 to 1/5: done; test 0/n and the name: done; the Key's one-sample example now shows a
small wedge, since an empty dotted ring no longer occurs. EV column: length does not change the
category, a trailing dash reads as n/a; the upright rule: taken, the 24 px column restored.
Corners: may read as a selection; checked on the raised surfaces in both themes (C10.8 shots);
the import box now uses `Corners`; in forced colours they are CanvasText brackets, accepted.

## Consequences

No pie when n ≤ 1 (the Key says so); `EvidenceRule` gains `length="v"`; SYSTEM.md updated.

## Revisit when

A reader takes the upright mark for a pipe or a scrollbar, or the handoff is redrawn.
