// Timing values JavaScript needs (handoff Components and Motion) that are not motion: delays
// and dwell times. Motion tokens are in ./tokens.ts (C8.4).

/** First tooltip waits this long; neighbours then open at once (Tooltip group). */
export const TOOLTIP_DELAY_MS = 400;

/** How long a toast stays when nothing pauses it. */
export const TOAST_MS = 4000;

/** How long "Copied" stays after a copy (handoff storyboard 5). */
export const COPIED_MS = 1500;

/** A reveal with no reply after this long reads "fetching" (MOTION.md storyboard 3). */
export const FETCHING_AFTER_MS = 150;

/** The reveal countdown ticks once a second. */
export const COUNTDOWN_TICK_MS = 1000;

/** How long each frame of the empty screen's demo holds (MOTION.md storyboard 6, about 10 s).
 *  A hold includes the transition that starts the step. */
export const DEMO_HOLD_MS = {
  rest: 800,
  point: 700,
  click: 160,
  menu: 500,
  saved: 800,
  grab: 200,
  carry: 1300,
  over: 400,
  open: 600,
  read: 2600,
  reset: 700,
} as const;
