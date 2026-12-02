// The empty-state demo (C10.5a, ADR-0036, MOTION.md storyboard 6). The still frame renders at
// once; the looping live half is a lazy chunk mounted only when motion is allowed, the window is
// visible and the slot is on screen. Pause holds the frame. The demo is decorative: the written
// steps beside it say the same thing.
import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useReducedMotion } from "../../../motion/reducedMotion";
import { HarScene } from "./HarScene";
import { DEMO_POSTER } from "./timeline";

const HarDemoLive = lazy(() => import("./HarDemoLive"));

function subscribeVisibility(onChange: () => void): () => void {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

/** False while the window is minimised or behind another tab. */
function useDocumentVisible(): boolean {
  return useSyncExternalStore(
    subscribeVisibility,
    () => document.visibilityState !== "hidden",
    () => true,
  );
}

/** False while the element is scrolled out of view (true where IntersectionObserver is absent). */
function useOnScreen(ref: React.RefObject<HTMLElement | null>): boolean {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (el === null || typeof IntersectionObserver !== "function") return;
    const observer = new IntersectionObserver((entries) => {
      const last = entries[entries.length - 1];
      if (last !== undefined) setOn(last.isIntersecting);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return on;
}

export interface DemoPlayback {
  /** Whether the live demo may run at all (motion allowed). */
  readonly motion: boolean;
  readonly paused: boolean;
  readonly setPaused: (paused: boolean) => void;
}

/** Shared by the frame and its Pause button, which sit apart in the layout. */
export function useDemoPlayback(): DemoPlayback {
  const motion = !useReducedMotion();
  const [paused, setPaused] = useState(false);
  return { motion, paused, setPaused };
}

export function HarDemo({ playback }: { playback: DemoPlayback }) {
  const frame = useRef<HTMLElement>(null);
  const visible = useDocumentVisible();
  const onScreen = useOnScreen(frame);
  const live = playback.motion && visible && onScreen;
  const still = <HarScene frame={DEMO_POSTER} live={false} />;
  return (
    <figure ref={frame} className="howto-frame" data-slot="demo" aria-hidden="true">
      {live ? (
        <Suspense fallback={still}>
          <HarDemoLive paused={playback.paused} />
        </Suspense>
      ) : (
        still
      )}
    </figure>
  );
}
