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
 * not-started: never handed to the browser, because one click may start only so many downloads.
 */
export type FileOutcome = "saved" | "downloaded" | "cancelled" | "failed" | "not-started";

export interface SaveResult {
  readonly files: readonly { readonly name: string; readonly outcome: FileOutcome }[];
}

export interface PlatformPort {
  readonly isDesktop: boolean;
  saveTextFiles(files: readonly TextFile[]): Promise<SaveResult>;
}
