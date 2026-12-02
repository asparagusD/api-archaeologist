// Test-only (imported by tests only, never by the app): a minimal Web Animations API for jsdom, which
// has none. Records each element.animate call and lets a test finish or cancel it.
import type { Frame } from "./play";

export class FakeAnimation {
  playState: AnimationPlayState = "running";
  readonly finished: Promise<FakeAnimation>;
  readonly effect: { getComputedTiming: () => { endTime: number } };
  readonly el: Element;
  readonly frames: Frame[];
  readonly options: KeyframeAnimationOptions;
  private readonly live: Set<FakeAnimation>;
  private settle!: { resolve: (a: FakeAnimation) => void; reject: (e: unknown) => void };

  constructor(
    el: Element,
    frames: Frame[],
    options: KeyframeAnimationOptions,
    live: Set<FakeAnimation>,
  ) {
    this.el = el;
    this.frames = frames;
    this.options = options;
    this.live = live;
    this.finished = new Promise((resolve, reject) => {
      this.settle = { resolve, reject };
    });
    const end = Number(options.delay ?? 0) + Number(options.duration ?? 0);
    this.effect = { getComputedTiming: () => ({ endTime: end }) };
  }

  cancel(): void {
    if (this.playState !== "idle" && this.playState !== "finished") {
      this.settle.reject(new DOMException("cancelled", "AbortError"));
    }
    this.playState = "idle";
    this.live.delete(this);
  }

  finish(): void {
    this.playState = "finished";
    this.live.delete(this);
    this.settle.resolve(this);
  }
}

export function installWaapi(): { all: FakeAnimation[]; restore: () => void } {
  const all: FakeAnimation[] = [];
  const live = new Set<FakeAnimation>();
  const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
  const saved = { animate: proto.animate, getAnimations: proto.getAnimations };
  proto.animate = function (this: Element, frames: Frame[], options: KeyframeAnimationOptions) {
    const a = new FakeAnimation(this, frames, options, live);
    all.push(a);
    live.add(a);
    return a;
  };
  proto.getAnimations = function (this: Element) {
    return [...live].filter((a) => a.el === this);
  };
  return {
    all,
    restore: () => {
      proto.animate = saved.animate;
      proto.getAnimations = saved.getAnimations;
    },
  };
}
