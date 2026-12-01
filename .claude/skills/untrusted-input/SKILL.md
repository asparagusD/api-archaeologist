---
name: untrusted-input
description: "Use for any code that reads, stores, displays or exports HAR content in the api-archaeologist repo."
---

# Untrusted input

Every string from a capture is hostile and secret (SPEC §5, CLAUDE.md constraints 3, 4, 5).

## Rules

1. **Hostile and secret by default**: every name, value, URL, header and body from the capture.
2. **Raw values exist only inside the worker.** Only Safe-typed data (Safe view-models)
   crosses to the UI.
3. **Maps for capture keys.** Property maps built from capture keys use `Map` or
   null-prototype objects (`Object.create(null)`); never plain object assignment with
   untrusted keys (`__proto__`, `constructor`).
4. **Bounded recursion.** Every recursive walk has a depth cap from `policy.ts`, or is
   iterative.
5. **Safe regular expressions.** Regexes applied to capture strings are anchored and linear:
   no nested quantifiers, no backtracking on unbounded input.
6. **Escaped display.** Control characters and bidirectional override characters are
   escaped or made visible before display; captured content is text, never markup.
7. **No capture value in diagnostics.** Not in console output, thrown messages, test
   snapshots or `docs/DEBUG_LOG.md`. Use names, counts and find numbers.
8. **Encoders for exports.** JSON, YAML and Markdown are produced through encoders; never
   string concatenation of capture content.
9. **Canaries never leak.** Canary strings from `tests/fixtures/` must never appear in any
   output, export, log or snapshot; the canary harness enforces it.
10. **No new capabilities.** Never add a network API, a shell, an opener or an HTTP plugin
    (Tauri or otherwise); no `eval`, `new Function`, `innerHTML` or
    `dangerouslySetInnerHTML`; never replay a request.

## Before committing

- Grep the diff for `fetch(`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`,
  `innerHTML`, `dangerouslySetInnerHTML`, `eval(`, `new Function`, `console.` in `src/`.
- New parsing or traversal code: a test with an oversized, deeply nested or hostile-key
  fixture.
