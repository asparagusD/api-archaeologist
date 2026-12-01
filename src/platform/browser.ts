// Browser adapter of the platform port (A10): used by the Vite dev server, Playwright and the
// MCP checks. Saving becomes a Blob download in C7.4.
import type { PlatformPort } from "./port";

export const browserPlatform: PlatformPort = {
  isDesktop: false,
  saveTextFiles: () => Promise.resolve({ kind: "not-implemented" }),
};
