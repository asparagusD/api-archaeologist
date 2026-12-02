// Tauri adapter of the platform port and the only module that imports @tauri-apps/* (layer
// rule 2). The window part serves the custom title bar (ADR-0030): one call per window action,
// each allowed by exactly one permission in src-tauri/capabilities/main.json.
// Saving calls the Rust `save_export` command once per file (ADR-0002): it opens the native save
// dialog with the app-chosen name and writes the text there; the native dialog asks
// before replacing a file (Windows' Save-dialog default, which rfd keeps; ADR-0032). Files are
// saved one after another, each with its own dialog. A cancelled dialog stops the export: the
// files after it are "not-started", so one cancel never means "skip one" (ADR-0032). Any reply
// other than the two known words is a failure, and the next file is still offered.
import { invoke, isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { FileOutcome, HostWindow, PlatformPort, SaveResult, TextFile } from "./port";

/** True inside the Tauri webview; reads a flag Tauri sets, with no IPC call. */
export const runningInTauri = (): boolean => isTauri();

export type Invoke = (command: string, args: Record<string, unknown>) => Promise<unknown>;

export async function saveThroughDialog(
  files: readonly TextFile[],
  call: Invoke = invoke,
): Promise<SaveResult> {
  const out: { name: string; outcome: FileOutcome }[] = [];
  let stopped = false;
  for (const f of files) {
    if (stopped) {
      out.push({ name: f.name, outcome: "not-started" });
      continue;
    }
    let outcome: FileOutcome;
    try {
      const reply = await call("save_export", { name: f.name, contents: f.text });
      outcome = reply === "saved" || reply === "cancelled" ? reply : "failed";
    } catch {
      outcome = "failed"; // a fixed code from Rust (invalid-name, write-error); not shown
    }
    out.push({ name: f.name, outcome });
    stopped = outcome === "cancelled";
  }
  return { files: out };
}

/** The parts of Tauri's Window the title bar uses (each needs its permission in main.json). */
export type TauriWindowLike = Pick<
  ReturnType<typeof getCurrentWindow>,
  | "isDecorated"
  | "minimize"
  | "toggleMaximize"
  | "close"
  | "startDragging"
  | "isMaximized"
  | "onResized"
  | "onFocusChanged"
>;

/** Turns a promised unlisten into a synchronous unsubscribe, safe to call before it resolves. */
function subscription(listening: Promise<() => void>): () => void {
  let stop: (() => void) | null = null;
  let cancelled = false;
  listening.then(
    (unlisten) => {
      if (cancelled) unlisten();
      else stop = unlisten;
    },
    () => undefined,
  );
  return () => {
    cancelled = true;
    stop?.();
  };
}

export function hostWindow(win: TauriWindowLike): HostWindow {
  return {
    frame: async () => ((await win.isDecorated()) ? "native" : "custom"),
    minimize: () => win.minimize(),
    toggleMaximize: () => win.toggleMaximize(),
    close: () => win.close(),
    startDragging: () => win.startDragging(),
    isMaximized: () => win.isMaximized(),
    onResized: (handler) => subscription(win.onResized(() => handler())),
    onFocusChanged: (handler) => subscription(win.onFocusChanged((e) => handler(e.payload))),
  };
}

let current: HostWindow | null = null;

export const tauriPlatform: PlatformPort = {
  isDesktop: true,
  saveTextFiles: (files) => saveThroughDialog(files),
  // Created on first use: getCurrentWindow reads Tauri's globals, which exist only in Tauri.
  get window() {
    current ??= hostWindow(getCurrentWindow());
    return current;
  },
};
