import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Keep Rust compiler errors visible in `tauri dev`.
  clearScreen: false,
  server: {
    // tauri.conf.json devUrl points at this fixed port; fail rather than move.
    port: 1420,
    strictPort: true,
    host: false,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
});
