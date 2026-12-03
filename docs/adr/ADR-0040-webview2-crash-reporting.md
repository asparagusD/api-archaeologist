# ADR-0040 WebView2 crash reports stay on the machine and are deleted

Status: accepted, 2026-12-03 (C11.6, fix for THREAT_MODEL T18). Verified on WebView2 runtime
158.0.4370.45.

## Context
How do we stop a renderer crash from carrying capture data off the machine or leaving it on disk?
C11.6 found (T18): after a forced out-of-memory, WebView2's Crashpad wrote a minidump that held
the capture's host name to `EBWebView\Crashpad\reports`, and its crash handler then held an HTTPS
connection to a Microsoft address; `--disable-breakpad` did not stop the dump. Facts, checked:
the WebView2 reference says that with `IsCustomCrashReportingEnabled` TRUE "Windows won't send
crash data to Microsoft endpoint" (default FALSE: "WebView will respect OS consent"), and that
minidumps are written to `FailureReportFolderPath` (ICoreWebView2Environment11), which "could
contain old minidump files". wry 0.57 builds its own environment without that option, but Tauri
2.12.6 accepts an environment from the app (`WebviewWindowBuilder::with_environment`, Windows).
webview2-com 0.39.1 (MIT, 2026-03-11) and windows-core 0.62.2 (MIT OR Apache-2.0, 2025-10-06)
are already in the tree through tauri and wry.

## Options
A. The shell creates the environment with custom crash reporting on (wry's default browser
arguments kept, Tauri's data folder) and deletes the minidumps under the failure report folder at
start, and best effort at exit. B. Only delete dumps. C. Leave it disclosed (C11.6 state).
D. Patch wry.

## Decision
A.

## Because
Privacy first: A stops the upload at its source, as documented and as measured (no crash handler
connection after a forced crash), and deletes the dump at the next start at the latest, and
usually at exit. B leaves the upload. C breaks "the app sends nothing anywhere" for every crash.
D forks a dependency days before release.
Cost: two direct crates already shipped, about 130 lines of Rust in one module (with
`CoInitializeEx`, linked from ole32 through windows-core, no new crate), one window built in
`setup` from the same config entry instead of by Tauri. The environment sets no UI language
(wry sets the user's): it affects only WebView2's own pages, such as its error page, and the app
sends no requests whose `Accept-Language` could matter.

## What the second opinion argued and how you answered it
Agreed with changes. Deleting only the top level of the folder would miss the dumps if
`FailureReportFolderPath` is `Crashpad` and would delete Crashpad's own files: now only `*.dmp`
files below it, at most three levels, and only inside the app's data folder (tests); measured:
four dumps in `Crashpad\reports` were deleted at start while `settings.dat` and `metadata` stayed.
COM may not be initialised in `setup`: it was not (the release exe exited at start; the debug
build printed CO_E_NOTINITIALIZED, DEBUG_LOG): `CoInitializeEx` added, as wry does. Language:
not set, with the reason above. Exit clean-up is best effort, the start clean-up is the
guarantee: wording fixed; measured: a dump from a forced crash was gone after a normal close.
T18 claimed too much on documentation alone: the desktop check now shows no crash handler
connection for 108 s after a forced out-of-memory (the unfixed build connected at once), the
runtime version is recorded, and the runtime's other connections stay disclosed. Taken: all.

## Consequences
`app.windows[main].create` is `false`; `src-tauri/src/webview_env.rs` owns the environment;
config tests pin the option, the window builder and the clean-up; the Cargo allow-list adds the
two crates for Windows only. The launcher's `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` still
overrides the browser arguments for development checks (ADR-0011).

## Revisit when
wry or Tauri expose the option themselves, WebView2 changes where it writes dumps, or a runtime
lacks ICoreWebView2Environment11 (the folder is then not cleared) or EnvironmentOptions3 (the
flag would then be ignored).
