// Timing values JavaScript needs (handoff Components and Motion) that are not motion: delays
// and dwell times. Motion tokens are in ./tokens.ts (C8.4).

/** First tooltip waits this long; neighbours then open at once (Tooltip group). */
export const TOOLTIP_DELAY_MS = 400;

/** How long a toast stays when nothing pauses it. */
export const TOAST_MS = 4000;

/** How long "Copied" stays after a copy (handoff storyboard 5). */
export const COPIED_MS = 1500;
