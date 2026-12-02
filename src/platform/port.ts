// The platform port (ARCHITECTURE "Ports and adapters", ADR-0002): the one interface through
// which the UI reaches the host. Opening needs no port (both builds use the File API). Saving
// writes each export file through the host: the Tauri adapter asks the native save dialog once
// per file (`save_export`), the browser adapter starts a download (A10). Outcomes are per file
// and value-free; no path ever comes back.

export interface TextFile {
  /** An app-chosen, portable name (exportFileName). */
  name: string;
  mediaType: string;
  text: string;
}

/**
 * saved: written where the user chose; downloaded: handed to the browser, which decides;
 * cancelled: the user closed the dialog; failed: not written (invalid name or a write error);
 * not-started: never offered: after a cancelled Save dialog (desktop, ADR-0032), or because one
 * click may start only so many downloads (browser).
 */
export type FileOutcome = "saved" | "downloaded" | "cancelled" | "failed" | "not-started";

export interface SaveResult {
  readonly files: readonly { readonly name: string; readonly outcome: FileOutcome }[];
}

/**
 * The desktop window, for the custom title bar (ADR-0030). `frame` says who draws the title bar:
 * "native" when tauri.conf.json keeps the Windows decorations, "custom" when it turns them off
 * and the app must draw the window buttons and the drag region itself. Members are functions
 * (not methods), so the UI can pass one on, such as onFocusChanged to the Toaster.
 */
export interface HostWindow {
  readonly frame: () => Promise<"native" | "custom">;
  readonly minimize: () => Promise<void>;
  readonly toggleMaximize: () => Promise<void>;
  readonly close: () => Promise<void>;
  readonly startDragging: () => Promise<void>;
  readonly isMaximized: () => Promise<boolean>;
  /** Calls back after every resize (maximize and restore included); returns the unsubscribe. */
  readonly onResized: (handler: () => void) => () => void;
  /** Calls back when the window gains (true) or loses (false) focus; returns the unsubscribe. */
  readonly onFocusChanged: (handler: (focused: boolean) => void) => () => void;
}

export interface PlatformPort {
  readonly isDesktop: boolean;
  saveTextFiles(files: readonly TextFile[]): Promise<SaveResult>;
  /** The desktop window, or null in the browser build (which draws a plain bar). */
  readonly window: HostWindow | null;
}
