// The empty-state demo's scene (C10.5a, MOTION.md storyboard 6): a generic browser with
// DevTools docked right on the Network panel, its HAR menu, the browser's download list, and the
// app's drop area straddling the browser's edge. Every word is synthetic (`example.test`) and
// fixed here: no capture data ever reaches it. One frame of the script is drawn at a time; the
// cursor and the carried file are placed on measured targets, so the scene fits any slot width.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { Icon } from "../../primitives/Icon";
import type { DemoFrame, DemoTarget } from "./timeline";

const FILE = "example.test.har";

interface Point {
  x: number;
  y: number;
}

/** Where the cursor's tip sits on each target, as a fraction of its box. */
const AIM: Record<DemoTarget, Point> = {
  rest: { x: 0.5, y: 0.5 },
  export: { x: 0.55, y: 0.6 },
  item: { x: 0.45, y: 0.6 },
  file: { x: 0.3, y: 0.6 },
  drop: { x: 0.32, y: 0.55 },
};

/** The cursor's tip for `target`, in the scene's own pixels. */
function aim(scene: HTMLElement, target: DemoTarget): Point | null {
  const el = scene.querySelector(`[data-demo-target="${target}"]`);
  if (el === null) return null;
  const s = scene.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  return {
    x: r.left - s.left + r.width * AIM[target].x,
    y: r.top - s.top + r.height * AIM[target].y,
  };
}

/** Measures the cursor and the carried file's places for this frame, again on resize. Only a
 *  live scene arms its transitions: the still (reduced motion, hidden) never glides. */
function usePlaces(frame: DemoFrame, live: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [places, setPlaces] = useState<{ cursor: Point; file: Point; drop: Point } | null>(null);
  useLayoutEffect(() => {
    const scene = ref.current;
    if (scene === null) return;
    const measure = () => {
      const cursor = aim(scene, frame.cursor);
      const file = aim(scene, "file");
      const drop = aim(scene, "drop");
      if (cursor !== null && file !== null && drop !== null) setPlaces({ cursor, file, drop });
    };
    measure();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(measure);
    observer.observe(scene);
    return () => observer.disconnect();
  }, [frame.cursor]);
  // Transitions start a frame after the first placement, so nothing glides in from the corner.
  const [ready, setReady] = useState(false);
  const placed = places !== null;
  useEffect(() => {
    if (!live || !placed || typeof requestAnimationFrame !== "function") return;
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, [live, placed]);
  return { ref, places, ready: live && ready };
}

/** Placeholder words: solid blocks, never lines (the line grammar means evidence). */
function Words({ w }: { w: "s" | "m" | "l" }) {
  return <span className="demo-words" data-w={w} />;
}

export function HarScene({ frame, live }: { frame: DemoFrame; live: boolean }) {
  const { ref, places, ready } = usePlaces(frame, live);
  // The carried file rides with the cursor, stays where it was dropped, and otherwise waits,
  // unseen, on the download row.
  const ride = frame.carry ? places?.cursor : frame.dropped ? places?.drop : places?.file;
  const style = {
    "--demo-cursor-x": `${places?.cursor.x ?? 0}px`,
    "--demo-cursor-y": `${places?.cursor.y ?? 0}px`,
    "--demo-file-x": `${ride?.x ?? 0}px`,
    "--demo-file-y": `${ride?.y ?? 0}px`,
  } as CSSProperties;
  const flag = (on: boolean) => on || undefined;
  return (
    <div
      ref={ref}
      className="demo-scene"
      data-demo={live ? "live" : "still"}
      data-placed={flag(places !== null)}
      data-ready={flag(ready)}
      style={style}
    >
      <div className="demo-browser">
        <div className="demo-bar">
          <Icon name="chevronLeft" />
          <Icon name="chevronRight" />
          <span className="demo-url">example.test</span>
          <span className="demo-download-icon">
            <Icon name="download" />
          </span>
        </div>
        <div className="demo-panes">
          <div className="demo-page">
            <Words w="l" />
            <Words w="m" />
            <Words w="l" />
            <Words w="s" />
          </div>
          <div className="demo-devtools">
            <div className="demo-tabs">
              <Words w="s" />
              <Words w="s" />
              <span className="demo-tab">Network</span>
            </div>
            <div className="demo-tools">
              <span className="demo-record" />
              <span
                className="demo-button"
                data-demo-target="export"
                data-hover={flag(frame.hover === "export" && !frame.menu)}
                data-pressed={flag(frame.pressed && frame.cursor === "export")}
                data-open={flag(frame.menu)}
              >
                <Icon name="download" />
              </span>
              <span className="demo-filter" />
              <div className="demo-menu" data-open={flag(frame.menu)}>
                <span className="demo-item">Import HAR…</span>
                <span
                  className="demo-item"
                  data-demo-target="item"
                  data-hover={flag(frame.hover === "item")}
                >
                  Export HAR…
                </span>
              </div>
            </div>
            <div className="demo-rows">
              <span className="demo-row">
                <span className="demo-name">orders</span>
                <span className="demo-status">200</span>
              </span>
              <span className="demo-row">
                <span className="demo-name">1042</span>
                <span className="demo-status">200</span>
              </span>
              {(["m", "s", "l", "m"] as const).map((w, i) => (
                <span key={i} className="demo-row">
                  <Words w={w} />
                  <Words w="s" />
                </span>
              ))}
            </div>
          </div>
        </div>
        <div className="demo-downloads" data-open={flag(frame.download)}>
          <span className="demo-file" data-demo-target="file" data-lifted={flag(frame.carry)}>
            <Icon name="file" />
            <span className="demo-file-name">{FILE}</span>
          </span>
        </div>
      </div>
      <div
        className="demo-drop"
        data-demo-target="drop"
        data-over={flag(frame.over)}
        data-dropped={flag(frame.dropped)}
      >
        <span className="demo-drop-title">Drop a .har file here</span>
        <span className="demo-drop-file">
          <Icon name="file" />
          <span className="demo-file-name">{FILE}</span>
        </span>
        <span className="demo-drop-fill" />
      </div>
      <span className="demo-ghost" data-on={flag(frame.carry)} data-carry={flag(frame.carry)}>
        <Icon name="file" />
        <span className="demo-file-name">{FILE}</span>
      </span>
      <span className="demo-rest" data-demo-target="rest" />
      <svg
        className="demo-cursor"
        data-carry={flag(frame.carry)}
        data-pressed={flag(frame.pressed)}
        viewBox="0 0 16 16"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M1.5 1.5 L1.5 13 L4.5 10 L7 15 L9 14 L6.5 9 L10.5 9 Z" />
      </svg>
    </div>
  );
}
