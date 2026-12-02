// The reveal's hatch wipe (C10.4d, MOTION.md storyboard 3): when the one value arrives, a
// hatched cover (the Withheld primitive, so the grammar is drawn where it always is) slides off
// it inside a clip (translateX 0 to 100%, --dur-wipe, ease-out), then goes. It plays for the
// keyboard's Enter-and-confirm too (storyboard 3). Reduced motion: the cover fades in 120 ms.
// Hiding is never animated: the value leaves the DOM at once (privacy over polish).
import { useLayoutEffect, useRef, useState } from "react";
import { play } from "../../motion/play";
import { DURATION } from "../../motion/tokens";
import { Withheld } from "../primitives/Evidence";

export function RevealWipe() {
  const cover = useRef<HTMLSpanElement>(null);
  const [done, setDone] = useState(false);
  useLayoutEffect(() => {
    const el = cover.current;
    if (el === null) return;
    const wipe = play(
      el,
      [
        { transform: "none", opacity: 1 },
        { transform: "translateX(100%)", opacity: 0 },
      ],
      { duration: "wipe", easing: "out", hold: true, input: "event" },
    );
    // A timer, not the animation, removes the cover (MOTION.md).
    const timer = setTimeout(() => setDone(true), DURATION.wipe);
    return () => {
      clearTimeout(timer);
      wipe?.cancel();
    };
  }, []);
  if (done) return null;
  return (
    <span className="reveal-wipe" aria-hidden="true">
      <span ref={cover} className="reveal-wipe-cover">
        <Withheld />
      </span>
    </span>
  );
}
