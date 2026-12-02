// Shared by `npm run shots`, `e2e`, `bench` and `demo:readme` (C8.6b): starts the Vite dev
// server on a free local port and launches the Microsoft Edge installed on this machine through
// playwright-core (channel "msedge": the same Chromium engine as the WebView2 desktop window).
// Nothing is downloaded; the page loads only from 127.0.0.1.
import { fileURLToPath } from "node:url";
import { chromium, type Browser } from "playwright-core";
import { build, createServer, preview, type ViteDevServer } from "vite";

export interface Harness {
  readonly origin: string;
  readonly browser: Browser;
  close(): Promise<void>;
}

const CONFIG = fileURLToPath(new URL("../../vite.config.ts", import.meta.url));
const DIST = fileURLToPath(new URL("../../node_modules/.e2e-dist", import.meta.url));

async function launch(): Promise<Browser> {
  try {
    return await chromium.launch({ channel: "msedge", headless: true });
  } catch (e) {
    throw new Error(`Microsoft Edge could not be started: ${(e as Error).message.split("\n")[0]}`, {
      cause: e,
    });
  }
}

/**
 * The production build served by `vite preview` under the release CSP (C9.9b, `npm run e2e`):
 * what ships, with no dev client in the page. Built into node_modules/.e2e-dist so `dist/`
 * is left alone.
 */
export async function startProductionHarness(): Promise<Harness> {
  await build({ configFile: CONFIG, logLevel: "warn", build: { outDir: DIST, emptyOutDir: true } });
  const server = await preview({
    configFile: CONFIG,
    logLevel: "warn",
    build: { outDir: DIST },
    preview: { host: "127.0.0.1", port: 0, strictPort: false, open: false },
  });
  const address = server.httpServer.address();
  if (address === null || typeof address === "string") {
    await server.close();
    throw new Error("the preview server did not report a port");
  }
  let browser: Browser;
  try {
    browser = await launch();
  } catch (e) {
    await server.close();
    throw e;
  }
  return {
    origin: `http://127.0.0.1:${String(address.port)}`,
    browser,
    close: async () => {
      await browser.close();
      await server.close();
    },
  };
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
