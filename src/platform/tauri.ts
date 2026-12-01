// Tauri adapter of the platform port and the only module that imports @tauri-apps/* (layer
// rule 2). Saving becomes the Rust `save_export` command in C7.4 (ADR-0002).
import { isTauri } from "@tauri-apps/api/core";
import type { PlatformPort } from "./port";

/** True inside the Tauri webview; reads a flag Tauri sets, with no IPC call. */
export const runningInTauri = (): boolean => isTauri();

export const tauriPlatform: PlatformPort = {
  isDesktop: true,
  saveTextFiles: () => Promise.resolve({ kind: "not-implemented" }),
};
