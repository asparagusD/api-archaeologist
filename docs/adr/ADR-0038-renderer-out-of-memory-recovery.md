# ADR-0038 Recovery when an out-of-memory ends the renderer

Status: accepted, 2026-12-03 (C11.3). Amends ADR-0001 (D1) and ADR-0003 (D3).

## Context
What happens when an import runs the WebView2 renderer out of memory, and what do we promise?
ADR-0001 said the shell would reload the window with a value-free message; ADR-0003 and the
policy comment said the import warns above `supportedFileBytes` (100 MB) and asks to continue.
Facts, all checked: a 150 MB import with V8's heap capped at 128 MB ends the whole renderer, not
only the worker (C11.2, rerun in C11.3 on the release exe). WebView2 then shows its own page:
"This page is having a problem", "Error code: Out of Memory", a Refresh button, and nothing from
the capture (window screenshot `design/shots/desktop/c11-3-oom-error-page.png`; UI Automation tree:
one Refresh button). Refresh loads `http://tauri.localhost/` again: the empty import screen, no
endpoints, empty `localStorage`, none of the capture's hosts or paths in the page, and a
following import of `spec-examples` works (8 endpoints; `c11-3-after-refresh.png`); every request
went to `tauri.localhost` or Tauri IPC. Tauri 2.12.6 has a content-process-terminate hook on
macOS and iOS only (`OnWebContentProcessTerminate`, `tauri/src/app.rs`); on Windows a handler
needs the ICoreWebView2 `add_ProcessFailed` COM call through `webview2-com` and `windows` as new
direct crates and unsafe code. No confirmation step before reading exists: the
`file-above-supported` warning is built after reading (`readCapture.ts`) and shown with the
result (`App.tsx`); before reading, the empty screen states that files above 100 MB are read with
a warning. Nothing about a capture persists (ADR-0027: one theme key).

## Options
A. Rely on WebView2's page and its Refresh; correct the documents. B. A COM `ProcessFailed`
handler that reloads with our own message. C. A confirmation before reading above 100 MB, with A.
D. Lower `supportedFileBytes`.

## Decision
A. ADR-0001's shell reload and ADR-0003's "asks to continue" are withdrawn, not deferred.

## Because
Privacy and honest claims first: the capture is lost in every option, the error page shows no
capture value and nothing persists, so the security property (T4, T6) holds as measured. B buys
only our own wording for two new crates and unsafe COM code days before release. C repeats what
the empty screen already says before every import and would not stop a crash; it stays an option
if users report crashes. D is unmeasured on the 8 GB machine; no budget missed at 150 MB.

## What the second opinion argued and how you answered it
Agreed with changes. The premise was wrong: no warning is shown before reading; corrected here,
in ADR-0003 and in `policy.ts`. Run the real out-of-memory, not only `Page.crash`: done, the real
128 MB heap run only. Read the error page for capture text, then prove the app works after
Refresh: done. Amend every place that carries the old claim: ADR-0001, ADR-0003, ARCHITECTURE,
T4, TEST_REPORT and PROGRESS D1. A crash between 100 and 500 MB on a small machine is a known
gap against SPEC §9.6 ("a HAR near the file size limit"): recorded as a known limitation, not
as compliant. README wording: say the capture is lost and must be imported again. "Revisit if
users hit it" cannot fire without telemetry: replaced with observable triggers. Taken: all.

## Consequences
The README (C11.5) says: after a very large file the window may show an error page; Refresh
returns to an empty app, nothing was saved, import the file again or a smaller one. TEST_REPORT
records the recovery as verified with the WebView2 page. Known limitation: imports between 100
and 500 MB may fail on machines with less memory (8 GB unmeasured).

## Revisit when
Tauri ships a Windows process-failure hook, the 8 GB machine measurement fails below 500 MB, or an
issue report describes the crash.
