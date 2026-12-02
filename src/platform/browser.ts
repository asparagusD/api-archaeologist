// Browser adapter of the platform port (A10): used by the Vite dev server, Playwright and the
// MCP checks. Saving is a download per file: a Blob URL on a temporary link with the app-chosen
// name, clicked and removed; the browser decides where it goes and whether to ask, so the
// outcome is "downloaded", not "saved". Blob URLs are local; nothing leaves the machine.
// Chromium starts at most 10 downloads from one click and drops the rest silently (seen in
// C7.4 with Playwright, 12 files gave 10 downloads), so files after the first
// MAX_DOWNLOADS_PER_CLICK are reported "not-started" instead of claimed as downloaded.
import type { FileOutcome, PlatformPort, SaveResult, TextFile } from "./port";

export interface DownloadHost {
  readonly document: Pick<Document, "createElement" | "body">;
  readonly url: Pick<typeof URL, "createObjectURL" | "revokeObjectURL">;
  readonly later: (run: () => void) => void;
}

/** Downloads one user action may start in Chromium (observed, not a documented limit). */
export const MAX_DOWNLOADS_PER_CLICK = 10;

const defaultHost = (): DownloadHost => ({
  document,
  url: URL,
  // Revoking at once can cancel the download in some browsers; a short delay lets it start.
  later: (run) => void setTimeout(run, 1_000),
});

export function downloadFiles(
  files: readonly TextFile[],
  host: DownloadHost = defaultHost(),
): SaveResult {
  return {
    files: files.map((f, index) => {
      if (index >= MAX_DOWNLOADS_PER_CLICK) return { name: f.name, outcome: "not-started" };
      let outcome: FileOutcome = "downloaded";
      try {
        const href = host.url.createObjectURL(
          new Blob([f.text], { type: `${f.mediaType};charset=utf-8` }),
        );
        const link = host.document.createElement("a");
        link.href = href;
        link.download = f.name;
        link.rel = "noopener";
        link.style.display = "none";
        host.document.body.append(link);
        link.click();
        link.remove();
        host.later(() => host.url.revokeObjectURL(href));
      } catch {
        outcome = "failed";
      }
      return { name: f.name, outcome };
    }),
  };
}

export const browserPlatform: PlatformPort = {
  isDesktop: false,
  saveTextFiles: (files) => Promise.resolve(downloadFiles(files)),
  // No window to control: the browser draws its own frame, and the app shows a plain bar.
  window: null,
};
