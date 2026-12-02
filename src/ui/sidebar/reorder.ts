// The list's reorder on sort (C10.4d, storyboard 5, ADR-0035). Before a pointer-chosen sort,
// the drawn rows and origin headers are measured by key (getBoundingClientRect, so scrolling
// and running transforms are counted); after the list re-renders, those still drawn FLIP from
// their old place (translateY, --dur-reorder, ease-in-out) when 40 or fewer moved; rows that
// enter or leave the drawn window appear at once. Keyboard sorts never call it.
import { flipRows, measure, type Point } from "../../motion/flip";

const keyOf = (el: HTMLElement): string | null =>
  el.dataset.id !== undefined
    ? `r:${el.dataset.id}`
    : el.dataset.origin !== undefined
      ? `h:${el.dataset.origin}`
      : null;

const drawn = (list: HTMLElement) => [
  ...list.querySelectorAll<HTMLElement>("[data-id], [data-origin]"),
];

/** Where each drawn row and origin header is now, by key. */
export function captureOrder(list: HTMLElement): Map<string, Point> {
  const at = new Map<string, Point>();
  for (const el of drawn(list)) {
    const key = keyOf(el);
    if (key !== null) at.set(key, measure(el));
  }
  return at;
}

/** Plays the reorder for what is drawn in both orders; returns the animations started. */
export function playReorder(list: HTMLElement, before: Map<string, Point>): Animation[] {
  const rows = new Map<HTMLElement, Point>();
  for (const el of drawn(list)) {
    const key = keyOf(el);
    const first = key === null ? undefined : before.get(key);
    if (first !== undefined) rows.set(el, first);
  }
  return flipRows(rows);
}
