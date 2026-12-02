// The custom window frame (C8.5b, ADR-0030, handoff S07): when the host window has no native
// decorations, the title bar draws minimize, maximize/restore and close (46 x 36) and every
// empty pixel of the bar drags the window; a double-click maximizes or restores. Everything
// goes through the platform port, so this file imports nothing from Tauri.
import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import type { HostWindow } from "../../platform/port";
import { Icon } from "../primitives/Icon";

/** Controls in the bar that keep their own clicks (never start a drag). */
const INTERACTIVE =
  "button, a, input, select, textarea, [role='separator'], [tabindex]:not([tabindex='-1'])";

export interface WindowChrome {
  buttons?: ReactNode;
  onBarMouseDown?: (e: MouseEvent<HTMLElement>) => void;
}

export function useWindowChrome(win: HostWindow | null): WindowChrome {
  const [frame, setFrame] = useState<"native" | "custom" | null>(null);
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    if (win === null) return;
    let live = true;
    void win.frame().then((f) => live && setFrame(f));
    const update = () => void win.isMaximized().then((m) => live && setMaximized(m));
    update();
    const stop = win.onResized(update);
    return () => {
      live = false;
      stop();
    };
  }, [win]);

  if (win === null || frame !== "custom") return {};

  const onBarMouseDown = (e: MouseEvent<HTMLElement>) => {
    if (e.button !== 0 || (e.target as Element).closest(INTERACTIVE) !== null) return;
    e.preventDefault();
    void (e.detail === 2 ? win.toggleMaximize() : win.startDragging());
  };

  const buttons = (
    <span className="winbtns">
      <button
        type="button"
        className="winbtn"
        aria-label="Minimize"
        onClick={() => void win.minimize()}
      >
        <Icon name="minimize" />
      </button>
      <button
        type="button"
        className="winbtn"
        aria-label={maximized ? "Restore" : "Maximize"}
        onClick={() => void win.toggleMaximize()}
      >
        <Icon name={maximized ? "restore" : "maximize"} />
      </button>
      <button
        type="button"
        className="winbtn winbtn-close"
        aria-label="Close"
        onClick={() => void win.close()}
      >
        <Icon name="close" />
      </button>
    </span>
  );
  return { buttons, onBarMouseDown };
}
