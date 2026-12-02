// FLIP for the shared-element and reorder patterns (C8.4, ADR-0029). Measure the first rect,
// let the DOM change, then play from the old place to the new one. Translate only: scaling
// would distort the text that travels (selection's mono path, sorted rows).
import { interrupt, play } from "./play";
import { prefersReducedMotion } from "./reducedMotion";
import { REORDER_MAX_ROWS } from "./tokens";

export interface Point {
  left: number;
  top: number;
}

/** Where an element is drawn now, including any transform still running. */
export function measure(el: Element): Point {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top };
}

/**
 * Shared element: `el` is now in its new place; `first` is where the user last saw it (the
 * same element before a re-render, or the row it came from). Pointer input only: keyboard
 * selection swaps at once. Reduced motion: a 120 ms crossfade in place, no travel.
 */
export function flip(
  el: HTMLElement,
  first: Point,
  input: "pointer" | "keyboard" = "pointer",
): Animation | null {
  interrupt(el);
  if (input === "keyboard") return null;
  if (prefersReducedMotion()) {
    return play(el, [{ opacity: 0 }, { opacity: 1 }], { duration: "travel", easing: "out" });
  }
  const last = measure(el);
  const dx = first.left - last.left;
  const dy = first.top - last.top;
  if (dx === 0 && dy === 0) return null;
  return play(el, [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], {
    duration: "travel",
    easing: "inOut",
    input,
  });
}

/**
 * Reorder (sort): rows move to their new places, only when 40 or fewer visible rows move;
 * otherwise, and under reduced motion, the reorder is instant.
 */
export function flipRows(rows: Map<HTMLElement, Point>): Animation[] {
  const moves: [HTMLElement, number, number][] = [];
  for (const [el, first] of rows) {
    interrupt(el);
    const last = measure(el);
    if (first.left !== last.left || first.top !== last.top) {
      moves.push([el, first.left - last.left, first.top - last.top]);
    }
  }
  if (moves.length > REORDER_MAX_ROWS) return [];
  const played: Animation[] = [];
  for (const [el, dx, dy] of moves) {
    const a = play(el, [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], {
      duration: "reorder",
      easing: "inOut",
      reduced: "none",
    });
    if (a !== null) played.push(a);
  }
  return played;
}
