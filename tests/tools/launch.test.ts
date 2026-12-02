// Tests for the desktop launcher (ADR-0011): the WebView2 DevTools port is set only on the launched
// process, matches the webview-cdp MCP entry, and no build or script opens it any other way.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEVTOOLS_PORT, devtoolsEnv } from "../../tools/desktop/launch.ts";

const repoFile = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");
type Server = { command?: string; args?: string[] };
const servers = (JSON.parse(repoFile(".mcp.json")) as { mcpServers: Record<string, Server> })
  .mcpServers;

describe("devtoolsEnv", () => {
  it("adds a V8 heap limit for this process only when asked (C11.2 forced out-of-memory)", () => {
    expect(devtoolsEnv({}, DEVTOOLS_PORT, 256).WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS).toBe(
      `--remote-debugging-port=${String(DEVTOOLS_PORT)} --js-flags=--max-old-space-size=256`,
    );
  });

  it("adds the debugging port to a copy of the environment and leaves the input untouched", () => {
    const base = { PATH: "x", OTHER: "y" };
    const env = devtoolsEnv(base);
    expect(env).toEqual({
      PATH: "x",
      OTHER: "y",
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${DEVTOOLS_PORT}`,
    });
    expect(base).toEqual({ PATH: "x", OTHER: "y" });
  });
});

describe("webview-cdp MCP entry", () => {
  const entry = servers["webview-cdp"];
  const devtools = servers["chrome-devtools"];

  it("attaches chrome-devtools-mcp to the launcher's loopback port", () => {
    const args = entry?.args ?? [];
    const url = args[args.indexOf("--browserUrl") + 1];
    expect(url).toBe(`http://127.0.0.1:${DEVTOOLS_PORT}`);
  });

  it("uses the same pinned package as chrome-devtools, with telemetry and CrUX off", () => {
    const pin = (devtools?.args ?? []).find((a) => a.startsWith("chrome-devtools-mcp@"));
    expect(pin).toMatch(/^chrome-devtools-mcp@\d+\.\d+\.\d+$/);
    expect(entry?.args).toContain(pin);
    expect(entry?.args).toEqual(
      expect.arrayContaining(["--no-usage-statistics", "--no-performance-crux"]),
    );
    expect(entry?.args).not.toContain("--headless");
  });

  it("replaces the bridge-based tauri server", () => {
    expect(servers).not.toHaveProperty("tauri");
    expect(repoFile(".mcp.json")).not.toMatch(/tauri-mcp-server|mcp-bridge/);
  });
});

describe("the debugging port is opened only by the launcher", () => {
  it("is not in any window config of tauri.conf.json", () => {
    expect(repoFile("src-tauri/tauri.conf.json")).not.toMatch(
      /additionalBrowserArgs|remote-debugging/,
    );
  });

  it("is not set by any npm script except through the launcher", () => {
    const scripts = (JSON.parse(repoFile("package.json")) as { scripts: Record<string, string> })
      .scripts;
    expect(scripts["tauri:dev:cdp"]).toBe("node tools/desktop/launch.ts dev");
    expect(scripts["desktop:cdp"]).toBe("node tools/desktop/launch.ts release");
    for (const [name, command] of Object.entries(scripts)) {
      expect(command, name).not.toMatch(/WEBVIEW2|remote-debugging/);
    }
  });
});
