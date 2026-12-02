// usePresence: enter and exit for our own elements (C8.4). Base UI overlays already expose
// data-starting-style / data-ending-style and use CSS transitions instead. The element stays
// mounted until its exit finishes; opening again mid-exit interrupts it from where it is.
import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { play, type Frame } from "./play";
import type { DurationName } from "./tokens";

export interface PresenceSpec {
  enter: Frame[];
  exit: Frame[];
  enterDuration: DurationName;
  exitDuration: DurationName;
}

/** Storyboard default (popover, dialog, toast): opacity and a 4 px rise, 180 ms in, 120 out. */
export const RISE: PresenceSpec = {
  enter: [
    { opacity: 0, transform: "translateY(4px)" },
    { opacity: 1, transform: "none" },
  ],
  exit: [
    { opacity: 1, transform: "none" },
    { opacity: 0, transform: "translateY(4px)" },
  ],
  enterDuration: "enter",
  exitDuration: "exit",
};

/**
 * Returns whether the element should be rendered. `spec` must be a stable value (a module
 * constant). Nothing animates on the first render: only a change of `open` does.
 */
export function usePresence(
  open: boolean,
  ref: RefObject<HTMLElement | null>,
  spec: PresenceSpec = RISE,
): boolean {
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  const shown = useRef(open);

  useLayoutEffect(() => {
    if (shown.current === open) return;
    shown.current = open;
    const el = ref.current;
    if (el === null) return;
    if (open) {
      play(el, spec.enter, { duration: spec.enterDuration, easing: "out" });
      return;
    }
    const exit = play(el, spec.exit, { duration: spec.exitDuration, easing: "out", hold: true });
    // Reopening cancels the exit, which rejects `finished`: the element then stays.
    (exit?.finished ?? Promise.resolve()).then(
      () => setMounted(false),
      () => undefined,
    );
  }, [open, ref, spec]);

  return mounted;
}
