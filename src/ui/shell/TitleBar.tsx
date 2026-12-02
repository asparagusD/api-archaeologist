// The title bar (C8.5, handoff S07): app mark, capture name in the serif, entry count, Import,
// Export (the one primary), theme and the Key toggle. The browser build and the native frame
// get this plain bar; with the custom frame (ADR-0030) the caller adds window buttons and the
// drag handler, so this file knows nothing about the host.
import type { MouseEvent, ReactNode } from "react";
import { count } from "../importText";
import { Button, Kbd } from "../primitives/Button";
import { Icon } from "../primitives/Icon";
import { Tooltip } from "../primitives/Overlays";
import { KEY_STRIP_ID } from "./KeyStrip";
import type { ThemePreference } from "../theme";

const NEXT_THEME: Record<ThemePreference, ThemePreference> = {
  system: "light",
  light: "dark",
  dark: "system",
};

export interface TitleBarProps {
  /** The opened file's name, or null before any capture. */
  captureName: string | null;
  entries: number | null;
  onImport: () => void;
  /** Undefined while there is nothing to export: the button is then disabled. */
  onExport?: (() => void) | undefined;
  theme: ThemePreference;
  onTheme: (next: ThemePreference) => void;
  keyShown: boolean;
  onToggleKey: () => void;
  /** Custom frame only: the window buttons, drawn at the right edge. */
  windowButtons?: ReactNode;
  /** Custom frame only: mouse down on an empty part of the bar (drag, double-click). */
  onBarMouseDown?: ((e: MouseEvent<HTMLElement>) => void) | undefined;
}

export function TitleBar(p: TitleBarProps) {
  return (
    <header
      className="titlebar"
      data-custom={p.windowButtons === undefined ? undefined : ""}
      onMouseDown={p.onBarMouseDown}
    >
      <span className="titlebar-app">
        <AppMark />
        {/* The page heading is the capture name; before a capture, the app name. */}
        {p.captureName === null ? (
          <h1 className="titlebar-appname">API Archaeologist</h1>
        ) : (
          <span className="titlebar-appname">API Archaeologist</span>
        )}
      </span>
      <span className="titlebar-sep" aria-hidden="true">
        /
      </span>
      {p.captureName === null ? (
        <span className="titlebar-none">No capture open</span>
      ) : (
        <>
          <h1 className="titlebar-capture" title={p.captureName}>
            {p.captureName}
          </h1>
          {p.entries !== null && (
            <span className="titlebar-count">
              {count(p.entries)} {p.entries === 1 ? "entry" : "entries"}
            </span>
          )}
        </>
      )}
      <span className="titlebar-actions">
        <Button onClick={p.onImport}>
          Import <Kbd>Ctrl O</Kbd>
        </Button>
        <Button variant="primary" onClick={p.onExport} disabled={p.onExport === undefined}>
          Export <Kbd>Ctrl E</Kbd>
        </Button>
        <Tooltip label={`Theme: ${p.theme}`}>
          <Button
            variant="ghost"
            icon
            aria-label={`Theme: ${p.theme}. Switch to ${NEXT_THEME[p.theme]}`}
            onClick={() => p.onTheme(NEXT_THEME[p.theme])}
          >
            <Icon name="theme" />
          </Button>
        </Tooltip>
        {/* A disclosure of the Key strip, so it stays outlined (S03a, S07); the ink fill is
            the open popover's (C01 "Open toggle"). */}
        <Button aria-expanded={p.keyShown} aria-controls={KEY_STRIP_ID} onClick={p.onToggleKey}>
          Key <Kbd>Ctrl L</Kbd>
        </Button>
      </span>
      {p.windowButtons}
    </header>
  );
}

/** The app mark (handoff S07, D01): a stepped section, 1 px strokes, drawn on the 14 px grid. */
export function AppMark() {
  return (
    <svg className="app-mark" viewBox="0 0 14 14" aria-hidden="true" focusable="false">
      <path d="M1.5 3.5 H12.5 V11.5 H1.5 Z M1.5 6.5 H5.5 V8.5 H9.5 V11.5" />
    </svg>
  );
}
