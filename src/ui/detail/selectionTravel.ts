// The selection travel's hand-off (C10.4b, storyboard 4, ADR-0035): the endpoint list records
// where the selected row's path was drawn when a click or Enter selects it; the detail header,
// mounting for that endpoint in the same commit, takes it once and travels a copy from there.
// Arrows, Space, search results and the section drawing record nothing, so they swap at once.
import { DURATION } from "../../motion/tokens";

interface Origin {
  readonly id: string;
  readonly left: number;
  readonly top: number;
  readonly at: number;
}

let origin: Origin | null = null;

/** Records the row's drawn position for `id` (a click or Enter in the list). */
export function markTravel(id: string, el: Element): void {
  const r = el.getBoundingClientRect();
  origin = { id, left: r.left, top: r.top, at: performance.now() };
}

/** The origin for `id` if one was recorded for it within one travel's time. It is not
 *  cleared on reading, so a re-run of the same mount (React StrictMode) finds it again; a new
 *  record or the time limit retires it. */
export function takeTravel(id: string): { left: number; top: number } | null {
  const o = origin;
  if (o === null || o.id !== id || performance.now() - o.at > DURATION.travel) return null;
  return { left: o.left, top: o.top };
}
