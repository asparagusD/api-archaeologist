// The Stratum window shell (C8.5, handoff S03 and M01): title bar on top, a resizable sidebar
// and the detail area in the middle, the Key strip with the status line at the bottom. Frames
// are hairline rules and corner marks, never shadows. Contents come from the caller: the lab
// passes static sample view-models, the app its real screens (C9 fills the sidebar).
import {
  useCallback,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { KeyStrip } from "./KeyStrip";

/** Handoff gaps: the sidebar resizes between 280 and 480 px (default 320, 280 below 1280 wide). */
export const SIDEBAR_MIN = 280;
export const SIDEBAR_MAX = 480;
const STEP = 16;

export const clampSidebar = (px: number): number =>
  Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, Math.round(px)));

interface ShellProps {
  titleBar: ReactNode;
  /** Omitted until there is something to list: the detail area then takes the full width. */
  sidebar?: ReactNode;
  sidebarLabel?: string;
  /** The status line at the end of the Key strip (announced politely). */
  status?: ReactNode;
  /** Whether the Key strip is shown (Ctrl L and the Key button toggle it). */
  keyShown: boolean;
  /** Laid over the body (sidebar and detail) while it plays: the excavation finish (C10.2). */
  cover?: ReactNode;
  children: ReactNode;
}

export function Shell({
  titleBar,
  sidebar,
  sidebarLabel = "Endpoints",
  status,
  keyShown,
  cover,
  children,
}: ShellProps) {
  const [width, setWidth] = useState<number | null>(null);
  const style = width === null ? undefined : ({ "--sidebar-w": `${width}px` } as CSSProperties);
  return (
    <div className="shell" data-sidebar={sidebar === undefined ? undefined : ""} style={style}>
      {titleBar}
      {sidebar !== undefined && (
        <>
          <nav className="shell-sidebar" aria-label={sidebarLabel}>
            {sidebar}
          </nav>
          <ResizeHandle width={width} onWidth={setWidth} />
        </>
      )}
      <main className="shell-detail">{children}</main>
      {cover === undefined ? null : <div className="shell-cover">{cover}</div>}
      <KeyStrip shown={keyShown} status={status} />
    </div>
  );
}

const KEYS: Record<string, (px: number) => number> = {
  ArrowLeft: (px) => px - STEP,
  ArrowRight: (px) => px + STEP,
  Home: () => SIDEBAR_MIN,
  End: () => SIDEBAR_MAX,
};

/** The sidebar's right edge: drag it, or focus it and use the arrow keys, Home and End. */
function ResizeHandle({ width, onWidth }: { width: number | null; onWidth: (px: number) => void }) {
  /** The sidebar's drawn width, kept current by a ResizeObserver (it follows the CSS default,
   *  320 or 280, until the user resizes it). */
  const [drawn, setDrawn] = useState<number | null>(null);
  // A stable ref callback (React 19 runs its returned cleanup when the handle unmounts).
  const attach = useCallback((el: HTMLDivElement | null) => {
    const sidebar = el?.previousElementSibling;
    if (sidebar === null || sidebar === undefined || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry !== undefined) setDrawn(Math.round(entry.contentRect.width));
    });
    observer.observe(sidebar);
    return () => observer.disconnect();
  }, []);
  const current = () => width ?? drawn ?? SIDEBAR_MIN;

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button === 0) e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const left = e.currentTarget.previousElementSibling?.getBoundingClientRect().left ?? 0;
    onWidth(clampSidebar(e.clientX - left));
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const next = KEYS[e.key];
    if (next === undefined) return;
    e.preventDefault();
    onWidth(clampSidebar(next(current())));
  };

  return (
    <div
      ref={attach}
      className="shell-resize"
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize the sidebar"
      aria-valuemin={SIDEBAR_MIN}
      aria-valuemax={SIDEBAR_MAX}
      aria-valuenow={current()}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onKeyDown={onKeyDown}
    />
  );
}
