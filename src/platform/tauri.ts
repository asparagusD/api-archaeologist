// Tauri adapter of the platform port and the only module that imports @tauri-apps/* (layer
// rule 2). Saving calls the Rust `save_export` command once per file (ADR-0002): it opens the
// native save dialog with the app-chosen name and writes the text there; the native dialog asks
// before replacing a file. Files are saved one after another, each with its own dialog, and a
// cancelled dialog skips only that file. Any reply other than the two known words is a failure.
import { invoke, isTauri } from "@tauri-apps/api/core";
import type { FileOutcome, PlatformPort, SaveResult, TextFile } from "./port";

/** True inside the Tauri webview; reads a flag Tauri sets, with no IPC call. */
export const runningInTauri = (): boolean => isTauri();

export type Invoke = (command: string, args: Record<string, unknown>) => Promise<unknown>;

export async function saveThroughDialog(
  files: readonly TextFile[],
  call: Invoke = invoke,
): Promise<SaveResult> {
  const out: { name: string; outcome: FileOutcome }[] = [];
  for (const f of files) {
    let outcome: FileOutcome;
    try {
      const reply = await call("save_export", { name: f.name, contents: f.text });
      outcome = reply === "saved" || reply === "cancelled" ? reply : "failed";
    } catch {
      outcome = "failed"; // a fixed code from Rust (invalid-name, write-error); not shown
    }
    out.push({ name: f.name, outcome });
  }
  return { files: out };
}

export const tauriPlatform: PlatformPort = {
  isDesktop: true,
  saveTextFiles: (files) => saveThroughDialog(files),
};
