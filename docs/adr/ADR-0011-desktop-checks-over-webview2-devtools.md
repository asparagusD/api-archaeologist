# ADR-0011 Desktop checks over the WebView2 DevTools endpoint, no bridge plugin

Status: accepted, 2026-12-01 (C2.7). Supersedes the C0.3 plan for the `tauri` MCP server.

## Context
How does the agent see and operate the real desktop webview without weakening the baseline
(C2.2)? Checked: tauri-plugin-mcp-bridge 0.13.2 (MIT, 2026-10-22, maintained, matches the server)
needs `withGlobalTauri: true`, `mcp-bridge:default` (execute-js, execute-command, script injection,
backend state) and a WebSocket on 0.0.0.0:9223 by default; its source has no Origin check or
authentication (v0.13.2 websocket.rs, lib.rs, config.rs). WebView2 opens the standard DevTools
endpoint when `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=N` is set for the
process: it listened on 127.0.0.1 only and answered web `Origin` handshakes with 403 (spike).
chrome-devtools-mcp 1.14.0 `--browserUrl` drove the release exe: snapshot, upload ("3 entries"),
console, screenshot.

## Options
A. Bridge in a dev profile only (off-by-default debug-only feature, loopback, overlay config).
B. WebView2 DevTools endpoint for one process via chrome-devtools-mcp, plus windows-mcp.
C. Bridge in every debug build. D. windows-mcp alone.

## Decision
B, changed from the starting position (A); the `tauri` MCP server is removed.

## Because
Security first, then honest checks: B adds nothing to the product (no plugin, no global object,
no capability, no socket in any build), rejects web origins, and works on the release exe, so
desktop checks test what ships (release CSP, `withGlobalTauri: false`, T11, T14). A would add an
unauthenticated execute-js channel next to raw values that any local process or possibly a browser
tab could reach, and would check a configuration users never run. D cannot read the console or DOM.

## What the second opinion argued and how you answered it
It disagreed with A for those reasons and named B the strongest alternative if a spike showed
chrome-devtools-mcp attaching to WebView2; the spike did, so B is adopted. Its B conditions are
adopted too: the variable is set only on the launched process (never user-wide, which would open
ports in every WebView2 app), a fixed high port, the app closed after each check. Not needed now:
IPC monitoring (no app commands until C7.4; IPC shows in the Network domain, to confirm then).

## Consequences
`.mcp.json` drops `tauri` and adds `webview-cdp` (chrome-devtools-mcp `--browserUrl
http://127.0.0.1:9340`, usage statistics and CrUX off); `npm run tauri:dev:cdp` / `desktop:cdp`
launch the dev or release app with the port; THREAT_MODEL T17; CLAUDE.md, docs/MCP.md and the
mcp-usage desktop check follow (C2.7b).

## Revisit when
A check needs Rust backend state, or WebView2 stops honouring the variable or the Origin check.
