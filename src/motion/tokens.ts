// Motion tokens for JavaScript (C8.4, ADR-0029): the same values as the motion block of
// src/styles/tokens.css, named by purpose, for WAAPI calls that cannot read a CSS variable
// cheaply. tests/config/motion.test.ts fails if the two drift apart.

/** Curves from the Emil Kowalski tables; never a hand-made or built-in curve. */
export const EASE = {
  /** Entering or responding. */
  out: "cubic-bezier(0.23, 1, 0.32, 1)",
  /** Travel on screen. */
  inOut: "cubic-bezier(0.77, 0, 0.175, 1)",
  /** Only where time itself is shown (the hold ring). */
  time: "linear",
} as const;

/** Durations in milliseconds (handoff storyboards). Key = CSS token without `--dur-`. */
export const DURATION = {
  press: 140,
  "tooltip-in": 125,
  "tooltip-out": 80,
  enter: 180,
  fill: 180,
  slide: 180,
  exit: 120,
  reorder: 200,
  drain: 200,
  wipe: 200,
  rehatch: 160,
  settle: 240,
  travel: 260,
  lift: 400,
  outline: 150,
  hold: 600,
  crossfade: 120,
  "demo-travel": 600,
  "demo-carry": 1200,
  "demo-fill": 1200,
} as const;

export type DurationName = keyof typeof DURATION;

/** Distances and scales (CSS `--rise`, `--toast-rise`, `--press-travel`, `--scale-enter`). */
export const DISTANCE = { rise: 4, toastRise: 8, pressTravel: 1 } as const;
export const SCALE_ENTER = 0.97;
export const STAGGER_ROW_MS = 30;
/** An import stratum lifts by its own height (CSS `--lift`; 0% under reduced motion). */
export const LIFT = "-100%";
/** After an import, this many list rows settle (storyboard 1). */
export const SETTLE_ROWS = 8;

/** Sort rows animate only when this many or fewer visible rows move (storyboard 5). */
export const REORDER_MAX_ROWS = 40;

/** Sequences longer than this can be skipped with Esc, a click or any key (MOTION.md). */
export const SKIPPABLE_OVER_MS = 400;

/** Micro-interactions stay under about 200 ms; one signature animation under about 700 ms. */
export const BUDGET = { micro: 200, signature: 700 } as const;
