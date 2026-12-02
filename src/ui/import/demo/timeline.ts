// The empty-state demo's script (C10.5a, MOTION.md storyboard 6): each step is a whole frame of
// the scene and how long it holds before the next. Transitions between frames are CSS on
// transform and opacity with named tokens; this file only decides what shows and when.

/** Where the cursor points. Each name is a `data-demo-target` in the scene. */
export type DemoTarget = "rest" | "export" | "item" | "file" | "drop";

export interface DemoFrame {
  readonly cursor: DemoTarget;
  /** The cursor presses (the control under it shows pressed). */
  readonly pressed: boolean;
  /** The Network panel's HAR menu is open. */
  readonly menu: boolean;
  /** The control under the cursor shows hovered. */
  readonly hover: "export" | "item" | null;
  /** The browser's download list is open with the saved file. */
  readonly download: boolean;
  /** The file rides with the cursor. */
  readonly carry: boolean;
  /** The drop area is lit, as the app's own drop-over. */
  readonly over: boolean;
  /** The file has been dropped and opens. */
  readonly dropped: boolean;
}

const REST: DemoFrame = {
  cursor: "rest",
  pressed: false,
  menu: false,
  hover: null,
  download: false,
  carry: false,
  over: false,
  dropped: false,
};

const at = (patch: Partial<DemoFrame>, base: DemoFrame): DemoFrame => ({ ...base, ...patch });

function build(): readonly { frame: DemoFrame; hold: number }[] {
  const steps: { frame: DemoFrame; hold: number }[] = [];
  let f = REST;
  const step = (patch: Partial<DemoFrame>, hold: number) => {
    f = at(patch, f);
    steps.push({ frame: f, hold });
  };
  step({}, 800);
  step({ cursor: "export", hover: "export" }, 700);
  step({ pressed: true }, 160);
  step({ pressed: false, menu: true }, 500);
  step({ cursor: "item", hover: "item" }, 700);
  step({ pressed: true }, 160);
  step({ pressed: false, menu: false, hover: null, download: true }, 800);
  step({ cursor: "file" }, 700);
  step({ pressed: true }, 200);
  step({ carry: true, cursor: "drop" }, 1300);
  step({ over: true }, 400);
  step({ carry: false, pressed: false, over: false, download: false, dropped: true }, 600);
  step({ cursor: "rest" }, 2600);
  step({ dropped: false }, 700);
  return steps;
}

/** One loop, about 10 s. Holds include the transition that starts the step. */
export const DEMO_STEPS = build();

/** The still: the menu open with "Export HAR…" under the cursor (reduced motion, loading,
 *  hidden). It answers the demo's question on its own. */
export const DEMO_POSTER: DemoFrame = DEMO_STEPS[4]?.frame ?? REST;

export interface DemoLoop {
  /** Holds the current frame; the remaining hold is kept. */
  pause(): void;
  /** Continues from the held frame with what was left of its hold. */
  resume(): void;
  stop(): void;
}

/** Runs the steps in a loop: `show(i)` at once for step 0, then after each hold. */
export function runDemoLoop(
  holds: readonly number[],
  show: (index: number) => void,
  now: () => number = () => performance.now(),
): DemoLoop {
  let index = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let due = 0;
  let left = 0;
  let stopped = false;
  const arm = (ms: number) => {
    due = now() + ms;
    timer = setTimeout(next, ms);
  };
  function next() {
    index = (index + 1) % holds.length;
    show(index);
    arm(holds[index] ?? 0);
  }
  show(0);
  arm(holds[0] ?? 0);
  return {
    pause() {
      if (stopped || timer === null) return;
      clearTimeout(timer);
      timer = null;
      left = Math.max(0, due - now());
    },
    resume() {
      if (stopped || timer !== null) return;
      arm(left);
    },
    stop() {
      stopped = true;
      if (timer !== null) clearTimeout(timer);
      timer = null;
    },
  };
}
