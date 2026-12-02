// The title bar (C8.5, handoff S07): app mark, capture name in the serif, entry count, Import,
// Export (the one primary), theme and the Key toggle. The browser build and the native frame
// get this plain bar; with the custom frame (ADR-0030) the caller adds window buttons and the
// drag handler, so this file knows nothing about the host.
import type { MouseEvent, ReactNode, RefObject } from "react";
import { count } from "../importText";
import { Button, Kbd } from "../primitives/Button";
import { Icon } from "../primitives/Icon";
import { Popover, Tooltip } from "../primitives/Overlays";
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
  /** The Export button, so the export dialog can return focus to it (C9.8). */
  exportRef?: RefObject<HTMLButtonElement | null>;
  theme: ThemePreference;
  onTheme: (next: ThemePreference) => void;
  /** The Key popover (handoff S05a): open state, its change, and what it holds. */
  keyOpen: boolean;
  onKeyOpenChange: (open: boolean) => void;
  keyContent?: ReactNode;
  /** The Key button, so focus can return to it when the Key page closes. */
  keyRef?: RefObject<HTMLButtonElement | null>;
  /** The diagnostics count beside the entry count; opens the panel (SPEC §6.2). */
  diagnostics?: { readonly label: string; readonly onOpen: () => void } | undefined;
  /** Custom frame only: the window buttons, drawn at the right edge. */
  windowButtons?: ReactNode;
  /** Custom frame only: mouse down on an empty part of the bar (drag, double-click). */
  onBarMouseDown?: ((e: MouseEvent<HTMLElement>) => void) | undefined;
}

export function TitleBar({ exportRef, keyRef, ...p }: TitleBarProps) {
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
          {p.diagnostics === undefined ? null : (
            <button type="button" className="titlebar-diag" onClick={p.diagnostics.onOpen}>
              {p.diagnostics.label}
            </button>
          )}
        </>
      )}
      <span className="titlebar-actions">
        <Button onClick={p.onImport}>
          Import <Kbd>Ctrl O</Kbd>
        </Button>
        <Button
          {...(exportRef === undefined ? {} : { ref: exportRef })}
          variant="primary"
          onClick={p.onExport}
          disabled={p.onExport === undefined}
        >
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
        {/* Opens the Key popover; the ink fill is the open toggle's (C01, S05a). */}
        <Popover
          title="Key"
          align="end"
          open={p.keyOpen}
          onOpenChange={p.onKeyOpenChange}
          trigger={
            <Button {...(keyRef === undefined ? {} : { ref: keyRef })}>
              Key <Kbd>Ctrl L</Kbd>
            </Button>
          }
        >
          {p.keyContent}
        </Popover>
      </span>
      {p.windowButtons}
    </header>
  );
}

/** The app mark (handoff D01 "Section mark"): a square section through stepped strata, drawn
 *  pixel for pixel from the 16 px grid: a 1 px frame, a stratum boundary with a step, a cut,
 *  and a filled base layer with a raised block. Solid only: the grammar is never ornament. */
export function AppMark() {
  return (
    <svg
      className="app-mark"
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M0 0H16V1H0Z M0 0H1V16H0Z M15 0H16V10H15Z M1 6H7V7H1Z M6 6H7V10H6Z M6 9H15V10H6Z M9 11H16V12H9Z M0 12H16V16H0Z" />
    </svg>
  );
}
