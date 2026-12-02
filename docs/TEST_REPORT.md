# Test report: checks not verified

Checks that could not be run, with the reason (mcp-usage skill: never hand a check to the user,
never skip one silently). Each row names what it blocks and when it is retried.

| Check | Chunk | Why not run | If it fails | Retry |
|---|---|---|---|---|
| Custom title bar on Windows 10 (drag, resize border, maximize, shadow) | C8.5 | Only a Windows 11 machine is available | `decorations: true` (ADR-0030) | C11 release check |
| Narrator reading the custom window buttons | C8.5 | Narrator's speech cannot be read back by the tools; UI Automation names and roles were checked instead | `decorations: true` (ADR-0030) | C11 release check |
| Title bar at 150 % display scaling in the desktop window | C8.5 | Changing the OS scale is a system setting; the WebView2 DevTools endpoint did not answer on the third launch | Fix the bar's sizing | C8.6 screenshots |
