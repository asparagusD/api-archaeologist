// The excavation's finish (C10.2, storyboard 1, docs/design/MOTION_PLAN.md). When the worker
// says the analysis is ready, the last frame of the import view stays over the Explorer as a
// cover and lifts away while the first list rows settle. It plays once per import, only after a
// real `ready`, and never holds the user: the cover lets clicks through, any key or click ends
// it, and a timer, not an animation, decides when it is over (MOTION.md rules).
import { useEffect, useState } from "react";
import { DURATION, SETTLE_ROWS, STAGGER_ROW_MS } from "../../motion/tokens";
import type { ImportState, PhaseLog } from "../../state/store";

/** Lift, then the first rows settle 30 ms apart: 850 ms, inside the storyboard's 1,200. */
export const FINISH_MS = DURATION.lift + STAGGER_ROW_MS * (SETTLE_ROWS - 1) + DURATION.settle;

/** Reduced motion: one crossfade of the cover; the rows are there at once. */
export const REDUCED_FINISH_MS = DURATION.crossfade;

export interface Finish {
  readonly session: number;
  readonly fileName: string;
  /** The phase log as last shown: the cover repeats it, it never adds to it. */
  readonly phases: PhaseLog;
  /** False when no phase ever reached the screen (a fast import): there is nothing to lift. */
  readonly cover: boolean;
}

/** Starts the finish on the real importing → ready change; ends it on time, a key or a click. */
export function useExcavationFinish(
  status: ImportState,
  session: number,
  reduced: boolean,
): Finish | null {
  const [seen, setSeen] = useState(status);
  const [finish, setFinish] = useState<Finish | null>(null);
  if (seen !== status) {
    setSeen(status);
    if (seen.kind === "importing" && status.kind === "ready") {
      setFinish({
        session,
        fileName: seen.fileName,
        phases: seen.phases,
        cover: Object.keys(seen.phases).length > 0,
      });
    } else if (finish !== null) {
      // A new import, a cancel or a closed session ends the finish at once.
      setFinish(null);
    }
  }

  useEffect(() => {
    if (finish === null) return;
    const end = () => setFinish(null);
    const timer = setTimeout(end, reduced ? REDUCED_FINISH_MS : FINISH_MS);
    window.addEventListener("keydown", end, true);
    window.addEventListener("pointerdown", end, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", end, true);
      window.removeEventListener("pointerdown", end, true);
    };
  }, [finish, reduced]);

  return finish !== null && finish.session === session ? finish : null;
}
