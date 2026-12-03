// Desktop launcher for checks (ADR-0011): starts the app with WebView2's DevTools endpoint on
// 127.0.0.1:DEVTOOLS_PORT, set in the environment of this one child process only (never
// user-wide, which would open a port in every WebView2 app). The webview-cdp MCP server attaches
// to it. Development tool only: nothing in the app or its config opens the port.
// Usage (through npm): npm run tauri:dev:cdp   → `tauri dev` with the port
//                      npm run desktop:cdp     → the built release exe with the port
//                      npm run desktop:cdp -- --heap-mb 256 → and a small V8 heap (C11.2)
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { npmCliPath } from "../run-steps.mjs";

export const DEVTOOLS_PORT = 9340;

/** A copy of `base` with the WebView2 debugging port added; with `heapMb`, V8's old-space limit
 *  for this process too (C11.2: a forced out-of-memory without changing the app). */
export function devtoolsEnv(
  base: Record<string, string | undefined>,
  port: number = DEVTOOLS_PORT,
  heapMb?: number,
): Record<string, string | undefined> {
  const heap = heapMb === undefined ? "" : ` --js-flags=--max-old-space-size=${String(heapMb)}`;
  return {
    ...base,
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${String(port)}${heap}`,
  };
}

function fail(message: string): never {
  process.stderr.write(`launch: ${message}\n`);
  process.exit(2);
}

function main(mode: string | undefined, rest: string[]): void {
  const heapAt = rest.indexOf("--heap-mb");
  const heapMb = heapAt < 0 ? undefined : Number(rest[heapAt + 1]);
  if (heapMb !== undefined && !(Number.isInteger(heapMb) && heapMb > 0)) {
    fail("--heap-mb takes a whole number of megabytes");
  }
  const env = devtoolsEnv(process.env, DEVTOOLS_PORT, heapMb);
  let command: string;
  let args: string[];
  if (mode === "dev") {
    const cli = npmCliPath(process.env);
    if (cli === null) fail("start this through `npm run tauri:dev:cdp`");
    command = process.execPath;
    args = [cli, "run", "tauri", "dev"];
  } else if (mode === "release") {
    command = fileURLToPath(
      new URL("../../src-tauri/target/release/api-archaeologist.exe", import.meta.url),
    );
    if (!existsSync(command)) fail("no release exe; run `npm run tauri build -- --no-bundle`");
    args = [];
  } else {
    fail("usage: node tools/desktop/launch.ts dev|release [--heap-mb N]");
  }
  process.stdout.write(
    `DevTools endpoint http://127.0.0.1:${DEVTOOLS_PORT} (this app process only; closes with it)\n`,
  );
  const child = spawn(command, args, { env, stdio: "inherit", shell: false });
  child.on("exit", (code) => process.exit(code ?? 1));
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv[2], process.argv.slice(3));
}
