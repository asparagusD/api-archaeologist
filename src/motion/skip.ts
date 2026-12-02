// The skip rule (MOTION.md): a sequence longer than 400 ms jumps to its end state on Esc, a
// click or any key. Shorter ones are left alone. The listeners go away when the sequence ends.
import { SKIPPABLE_OVER_MS } from "./tokens";

function endOf(a: Animation): number {
  const t = a.effect?.getComputedTiming().endTime;
  return typeof t === "number" ? t : 0;
}

/** Makes `animations` skippable; returns a function that removes the listeners. */
export function skippable(animations: Animation[], target: EventTarget = window): () => void {
  const total = Math.max(0, ...animations.map(endOf));
  if (total <= SKIPPABLE_OVER_MS) return () => undefined;

  const skip = () => {
    for (const a of animations) {
      if (a.playState === "running" || a.playState === "paused") a.finish();
    }
    off();
  };
  const off = () => {
    target.removeEventListener("keydown", skip, true);
    target.removeEventListener("pointerdown", skip, true);
  };
  target.addEventListener("keydown", skip, true);
  target.addEventListener("pointerdown", skip, true);
  void Promise.allSettled(animations.map((a) => a.finished)).then(off);
  return off;
}
