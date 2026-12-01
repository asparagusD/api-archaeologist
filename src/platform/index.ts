// Chooses the platform adapter once at startup: Tauri inside the desktop webview, the browser
// adapter everywhere else.
import { browserPlatform } from "./browser";
import type { PlatformPort } from "./port";
import { runningInTauri, tauriPlatform } from "./tauri";

export function selectPlatform(inTauri: () => boolean = runningInTauri): PlatformPort {
  return inTauri() ? tauriPlatform : browserPlatform;
}
