# ADR-0034: The reconstruction plays on an endpoint's first opening, in the Overview

Status: accepted, 2026-12-03 (C10.3). Supersedes the reconstruction trigger of ADR-0033 and ADR-0024 (the Evidence "Group original paths" switch).

## Context

The C10.3 brief moves storyboard 2 to the Overview: when an endpoint with an inferred template
is first opened in a session (click, Enter or Space; arrow keys only move the list cursor), up
to three of its real paths collapse into the template, about 600 ms, skippable.

## Options

1. Switch trigger in Evidence, 1,200 ms (ADR-0033, storyboard 2 as drawn).
2. First opening of each endpoint, Overview, about 600 ms (the brief).
3. Option 2, but once per capture only (the second opinion's alternative).
4. No reconstruction (safe-to-cut 2).

## Decision

Option 2. No switch is built. The sequence is 620 ms from the tokens (travel, enter, two
`--dur-outline` strokes, now 150 ms each, press); paths are the Safe ones whose segments line up,
lowest find number first; the frame is the template claim's level through `Evidence`.

## Because

The owner's brief sets the trigger and length. It stays honest: the paths and the frame's line
come from the view-model, and the original paths stay listed below (constraint 6).

## What the second opinion argued and how you answered it

Agree with changes. Taken: the frame follows `templateClaim.level`, real parameter names and
several parameters, paths sorted by lowest find number, reserved height with `aria-hidden`
rows, a skip that never swallows its key, the count with level and k of n. Not taken: once per
capture. It said 60 endpoints mean 60 plays; the brief asks once per endpoint, and any click,
including the next endpoint's, ends it at once.

## Consequences

MOTION.md storyboard 2 and `--dur-outline` change; MOTION_PLAN drops the switch row.

## Revisit when

Browsing many parameterised endpoints feels slow: then play once per capture (option 3).
