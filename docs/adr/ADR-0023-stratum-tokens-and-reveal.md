# ADR-0023: Stratum tokens, accent use and the reveal interaction

Status: accepted, 2026-12-02 (CD1.2). Amends ADR-0022.

## Context

CD1.2 built direction A (ADR-0022) into 66 artboards. Vermilion sat at 1.05:1 lightness against
the 2xx green (ADR-0022's verdigris flaw, on the red/green pair); the accent had spread onto
progress and reveal; reveal was a hold with no keyboard path, under one shared button.

## Options

1. Keep vermilion, move status colours in lightness, keep the accent off state displays.
2. Ink as the only accent. 3. Verdigris after all.

## Decision

Option 1. 2xx is `#2A4B26` (light) and `#B5D19A` (dark); dark 5xx is `#F8CDD2`. Progress,
loading, hold fill and revealed values use ink. Each redacted value has its own "Reveal
original value" control: a 600 ms pointer hold, or Enter and a confirm step. The Key toggle is
Ctrl L, not a bare K (WCAG 2.1.4). Exact 4/3 dash and 1/2 dot edges are drawn with
gradients, because CSS `dashed` and `dotted` borders cannot draw those patterns.

## Because

- Accent vs 2xx is now 1.66 (light) and 1.9 (dark); status always carries its number.
- Spending the accent only on focus, selection and the primary action keeps it a signal.
- SPEC 5.3 wants a deliberate action on that single value; a hold alone excludes keyboard
  and screen-reader users.
- Option 2 loses the focus-ring colour cue; option 3 repeats ADR-0022's rejected clash.

## What the second opinion argued and how you answered it

It found schema "required" and evidence levels inconsistent (fixed: rule-9 set, all types
Uncertain when the sample limit is hit), the Evidence column lost at 1024 (kept; the find
number column goes instead), Authorization modelled as a parameter (now an A8 report row),
the request view called captured text (now "reconstructed") and colour-only sidebar status
(now class digits). It also asked to drop mean duration; kept, relabelled "Mean HAR time,
incl. queueing", because the brief asks for it and the HAR records it.

## Consequences

CD1.3 storyboards use ink for progress; grammar edges are gradients or SVG, never CSS dashed.

## Revisit when

WebView2 draws 1 px gradient dashes unevenly at 125 % or 150 % scaling (check in C8).
