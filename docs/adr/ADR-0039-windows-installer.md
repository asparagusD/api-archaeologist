# ADR-0039 The Windows installer

Status: accepted, 2026-12-03 (C11.6).

## Context
How is v0.1.0 installed on Windows, and may the installer use the network? The C11 plan cut the
MSI (safe-to-cut 5): installing it needs a UAC prompt the desktop check cannot approve, so it
would ship untested. Facts, checked in the Tauri 2 docs (context7, tauri-docs v2
"windows-installer"): the NSIS installer installs for the current user by default, into
`%LOCALAPPDATA%`, without administrator rights; `/S` installs silently. `webviewInstallMode`
decides how WebView2 is ensured: `downloadBootstrapper` (default, downloads and runs Microsoft's
bootstrapper only if the runtime is missing), `embedBootstrapper` (+1.8 MB, still downloads),
`offlineInstaller` (+127 MB), `fixedVersion` (+180 MB, ships its own runtime that never
updates), `skip` (the app does not start without the runtime). Windows 11 ships WebView2 and Windows 10
receives it through Windows Update (the Tauri docs say from the April 2018 release); Windows 10
is not verified for this app. Signing needs a paid certificate
(constraint 5).

## Options
A. NSIS only, `currentUser`, `downloadBootstrapper`, unsigned. B. As A with `offlineInstaller`.
C. As A with `skip`. D. NSIS and MSI.

## Decision
A.

## Because
Network silence and honest claims first: the app itself never uses the network (A12, T11). The
installer contacts Microsoft only on a machine without WebView2, which no supported Windows
lacks out of the box, and only to install Microsoft's runtime; the README says so, next to the installer's checksum. B adds 127 MB
to every download to cover a case the supported systems do not have. C trades that rare case
for an app that silently fails to start. D ships an installer path nobody ran. Unsigned:
SmartScreen warns, and the README explains it.

## What the second opinion argued and how you answered it
Agreed with changes. The README did not yet disclose the installer's possible download: added
to Install and to the security model. The WebView2 data folder keeps more than the theme (cache,
crash dumps) and survives uninstall: checked (112 MB left after a `/S` uninstall) and disclosed;
a crash dump from a forced out-of-memory held capture text, recorded as THREAT_MODEL T18. Canary
test of that folder after a normal session: no canary. Desktop check of `/S`, the shortcut, no
bootstrapper on this machine and a clean `/S` uninstall: done (TEST_REPORT DT-13 to DT-16).
Publish a SHA-256 with the release: recorded in BENCHMARKS, published in C11.7. The Windows 10
claim is softened. Taken: all.

## Consequences
`bundle.targets` is `["nsis"]`; config tests pin the target, the install mode, the WebView2 mode,
no signing and no updater artifacts. README Install and privacy sections describe the installer
and its one possible network use.

## Revisit when
A supported system lacks WebView2, signing becomes free for the project, or an MSI is needed for
managed deployment.
