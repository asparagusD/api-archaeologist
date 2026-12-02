// play: the one way JavaScript starts an animation (C8.4, ADR-0029). It takes transform and
// opacity only, named duration and easing tokens, and applies the rules in MOTION.md: nothing
// animates for keyboard input, reduced motion swaps movement for a crossfade (or nothing), and
// a new animation interrupts the running one from its current value.
import { prefersReducedMotion } from "./reducedMotion";
import { DURATION, EASE, type DurationName } from "./tokens";

/** Only the two compositor properties can be animated. */
export interface Frame {
  transform?: string;
  opacity?: number;
}

export interface PlayOptions {
  duration: DurationName;
  easing: keyof typeof EASE;
  delay?: number;
  /** What started it. Keyboard input never animates (arrow keys, shortcuts, typing). */
  input?: "pointer" | "keyboard" | "event";
  /** The reduced version: a 120 ms opacity crossfade (default) or nothing. */
  reduced?: "crossfade" | "none";
  /** Hold the last frame until the caller removes the element (exits only). */
  hold?: boolean;
}

/** Our own WAAPI animations; CSS transitions and CSS animations are left alone. */
function scripted(el: Element): Animation[] {
  // An environment without Web Animations (jsdom) has nothing running to interrupt.
  if (typeof el.getAnimations !== "function") return [];
  return el.getAnimations().filter((a) => !("transitionProperty" in a) && !("animationName" in a));
}

/** Cancels running scripted animations; returns the value they had reached. */
export function interrupt(el: Element): Frame | null {
  const running = scripted(el);
  if (running.length === 0) return null;
  const style = getComputedStyle(el);
  const from: Frame = {
    transform: style.transform === "none" ? "none" : style.transform,
    opacity: Number(style.opacity),
  };
  for (const a of running) a.cancel();
  return from;
}

function crossfade(frames: Frame[]): Frame[] | null {
  const opacities = frames.map((f) => f.opacity ?? 1);
  return opacities.every((o) => o === opacities[0]) ? null : opacities.map((o) => ({ opacity: o }));
}

/**
 * Animates `el` through `frames`. The last frame must equal the element's resting style: the
 * animation bridges to state the DOM already shows, it never holds state itself. Returns null
 * when nothing plays (keyboard input, or reduced motion with nothing left to fade).
 */
export function play(el: HTMLElement, frames: Frame[], opts: PlayOptions): Animation | null {
  if (opts.input === "keyboard") {
    interrupt(el);
    return null;
  }
  const reduce = prefersReducedMotion() && opts.easing !== "time";
  let keyframes: Frame[] | null = frames;
  let duration: number = DURATION[opts.duration];
  let easing: string = EASE[opts.easing];
  if (reduce) {
    keyframes = opts.reduced === "none" ? null : crossfade(frames);
    duration = DURATION.crossfade;
    easing = EASE.out;
  }
  const from = interrupt(el);
  // Without Web Animations (jsdom) nothing plays: the DOM already shows the end state.
  if (keyframes === null || typeof el.animate !== "function") return null;
  if (from !== null) {
    const first = keyframes[0] ?? {};
    keyframes = [
      {
        ...(first.transform !== undefined && { transform: from.transform }),
        ...(first.opacity !== undefined && { opacity: from.opacity }),
      },
      ...keyframes.slice(1),
    ];
  }
  const animation = el.animate(keyframes as Keyframe[], {
    duration,
    easing,
    delay: reduce ? 0 : (opts.delay ?? 0),
    fill: opts.hold === true ? "both" : "backwards",
  });
  // A cancelled animation rejects `finished`; callers never wait on it for state.
  animation.finished.catch(() => undefined);
  return animation;
}
