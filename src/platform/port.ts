// The platform port (ARCHITECTURE "Ports and adapters", ADR-0002): the one interface through
// which the UI reaches the host. Opening needs no port (both builds use the File API); saving is
// declared now and implemented in C7.4 (browser download, Tauri `save_export`).

export interface TextFile {
  name: string;
  mediaType: string;
  text: string;
}

export type SaveResult =
  | { kind: "saved" }
  | { kind: "cancelled" }
  | { kind: "failed"; reason: "write-error" }
  | { kind: "not-implemented" };

export interface PlatformPort {
  readonly isDesktop: boolean;
  saveTextFiles(files: readonly TextFile[]): Promise<SaveResult>;
}
