// The empty-state demo's live half (C10.5a): a lazy chunk that runs the loop over the scene.
// Loaded only when motion is allowed, the window is visible and the slot is on screen, so an
// import never waits on it; unmounting it stops the loop.
import { useEffect, useRef, useState } from "react";
import { HarScene } from "./HarScene";
import { DEMO_POSTER, DEMO_STEPS, runDemoLoop, type DemoLoop } from "./timeline";

const HOLDS = DEMO_STEPS.map((s) => s.hold);

export default function HarDemoLive({ paused }: { paused: boolean }) {
  const [index, setIndex] = useState(0);
  const loop = useRef<DemoLoop | null>(null);
  useEffect(() => {
    const running = runDemoLoop(HOLDS, (i) => setIndex(i));
    loop.current = running;
    return () => running.stop();
  }, []);
  useEffect(() => {
    if (paused) loop.current?.pause();
    else loop.current?.resume();
  }, [paused]);
  return <HarScene frame={DEMO_STEPS[index]?.frame ?? DEMO_POSTER} live />;
}
