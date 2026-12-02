import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tauriConf from "./src-tauri/tauri.conf.json" with { type: "json" };

type CspMap = Record<string, string>;

/** One CSP header value from a tauri.conf.json directive map (the single source of the policy). */
function cspHeader(csp: CspMap): string {
  return Object.entries(csp)
    .map(([directive, sources]) => `${directive} ${sources}`)
    .join("; ");
}

// https://vite.dev/config/
export default defineConfig({
  // Tailwind compiles src/styles/index.css, which index.html links as a stylesheet: CSS imported
  // from JS would arrive as runtime <style> tags, which style-src 'self' blocks (ADR-0026).
  plugins: [react(), tailwindcss()],
  // Keep Rust compiler errors visible in `tauri dev`.
  clearScreen: false,
  server: {
    // tauri.conf.json devUrl points at this fixed port; fail rather than move.
    port: 1420,
    strictPort: true,
    host: false,
    // The browser build (A10) runs under the same dev CSP as the desktop webview.
    headers: { "Content-Security-Policy": cspHeader(tauriConf.app.security.devCsp) },
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
  preview: {
    port: 1421,
    strictPort: true,
    host: false,
    // `vite preview` serves the production build under the release CSP.
    headers: { "Content-Security-Policy": cspHeader(tauriConf.app.security.csp) },
  },
  // client.ts starts the engine worker with { type: "module" }; emit it as an ES module to match.
  worker: { format: "es" },
  test: {
    projects: [
      {
        test: {
          name: "node",
          environment: "node",
          include: [
            "tests/**/*.test.ts",
            "src/engine/**/*.test.ts",
            "src/worker/**/*.test.ts",
            "src/platform/**/*.test.ts",
            "src/lab/**/*.test.ts",
          ],
        },
      },
      {
        test: {
          name: "dom",
          environment: "jsdom",
          include: [
            "src/ui/**/*.test.{ts,tsx}",
            "src/state/**/*.test.{ts,tsx}",
            "src/motion/**/*.test.{ts,tsx}",
          ],
        },
      },
    ],
  },
});
