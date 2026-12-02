// Shared by `npm run shots` and `npm run e2e` (C8.6b): starts the Vite dev server on a free
// local port and launches the Microsoft Edge installed on this machine through playwright-core
// (channel "msedge": the same Chromium engine as the WebView2 desktop window). Nothing is
// downloaded; the page loads only from 127.0.0.1.
import { fileURLToPath } from "node:url";
import { chromium, type Browser } from "playwright-core";
import { createServer, type ViteDevServer } from "vite";

export interface Harness {
  readonly origin: string;
  readonly browser: Browser;
  close(): Promise<void>;
}

export async function startHarness(): Promise<Harness> {
  const server: ViteDevServer = await createServer({
    configFile: fileURLToPath(new URL("../../vite.config.ts", import.meta.url)),
    // Its own dependency cache: sharing node_modules/.vite with a running `npm run dev` made
    // that server serve two copies of React after a harness run (C8.7, invalid hook call).
    cacheDir: fileURLToPath(new URL("../../node_modules/.vite-harness", import.meta.url)),
    // Not the app's fixed 1420 (tauri dev may be using it): any free port on loopback.
    // No HMR socket: a run never edits files, and the dev CSP allows only the app's own port.
    server: { host: "127.0.0.1", port: 0, strictPort: false, open: false, hmr: false },
    logLevel: "warn",
  });
  await server.listen();
  const address = server.httpServer?.address();
  if (address === null || address === undefined || typeof address === "string") {
    await server.close();
    throw new Error("the dev server did not report a port");
  }
  let browser: Browser;
  try {
    browser = await chromium.launch({ channel: "msedge", headless: true });
  } catch (e) {
    await server.close();
    throw new Error(`Microsoft Edge could not be started: ${(e as Error).message.split("\n")[0]}`, {
      cause: e,
    });
  }
  return {
    origin: `http://127.0.0.1:${address.port}`,
    browser,
    close: async () => {
      await browser.close();
      await server.close();
    },
  };
}
