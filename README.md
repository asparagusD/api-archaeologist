# API Archaeologist

API Archaeologist turns a browser's network log (a HAR file) into documentation for the HTTP API
behind a website. It groups the captured requests into endpoints, infers path templates,
parameters and JSON schemas from what it saw, and exports OpenAPI 3.1 (JSON and YAML) and
Markdown. Every statement is marked as observed in the capture or inferred from it, with the
number of samples behind it, and it all happens on your computer.

![A HAR file is opened; its requests become four endpoints; three paths collapse into the template /api/orders/{id}; a withheld cookie is shown hatched; the files are exported.](docs/media/demo.apng.png)

| The endpoint view | The export dialog |
|---|---|
| ![The detail of GET /products/{id}: the template drawn dashed as inferred from 3 of 3 samples, the 200 responses drawn solid as observed, and the three original paths with their find numbers.](docs/screenshots/light-1280x800--app-endpoint.png) | ![The Export dialog: one origin chosen, OpenAPI JSON, OpenAPI YAML and Markdown ticked, observed values off, and a summary of what will be written and what is left out.](docs/screenshots/light-1280x800--app-export.png) |

Windows 10 and 11 (x64). The same app also runs in a browser for development.

## What it promises

- **Observed and inferred are kept apart.** A path you captured is observed. A template such as
  `/orders/{id}`, a parameter type, a schema or `required` is inferred, and it says from how many
  samples (`3 of 3`). Nothing is invented: no endpoints, status codes, auth schemes or
  descriptions that the capture does not show. When the evidence is thin, the app keeps paths
  apart, widens a type or leaves a claim out.
- **Secrets are withheld.** Credentials, cookies and token-like values show as `[REDACTED]` in
  the app and in every export. You can reveal one value at a time on purpose; it hides itself
  again. Withholding is rule-based: a secret that matches no rule is shown like any other value.
- **The app sends nothing anywhere.** No network requests, no telemetry, no account, no AI
  service, no update check. Fonts are bundled. The window is drawn by Microsoft's WebView2
  runtime, which keeps its own connections to Microsoft; see [Security model](#security-model).

A capture shows what one session did, not what the API guarantees. Read the exports that way.

### Reading the lines

The app draws evidence with four line styles. They always mean the same thing and are never
decoration. Press **Ctrl L** for the Key.

| Line | Meaning |
|---|---|
| Solid `────` | Observed: seen in the capture (once, or several times) |
| Dashed `- - -` | Inferred from multiple samples: derived by a rule, with its support `k of n` |
| Hatched `▨▨▨` | Withheld: a value hidden because it may be secret |
| Dotted `·····` | Uncertain: too little evidence to say more |

A small pie shows how many samples held a field (`k/n`); with one sample there is no pie, only
the count. `№ 0004` is a find number: the entry's position in the HAR file, so you can trace any
claim back to the request it came from.

## Capture a HAR file

Open the site you want to document, then:

**Chrome and Edge**

1. Press **F12** and open the **Network** panel.
2. Reload the page, then use the site as usual so the requests you care about are recorded.
3. Click **Export HAR** (the download arrow in the Network toolbar).

Since Chromium 130, a plain click exports a *sanitized* HAR: `Cookie`, `Set-Cookie` and
`Authorization` headers are removed. That file works well here; the app simply sees no
credentials. A full export needs the DevTools setting **Allow to generate HAR (with sensitive
data)** (Settings › Preferences › Network) and a long press on Export to pick **Export HAR (with
sensitive data)**. You do not need it for this app, and a full HAR is a copy of your logged-in
session: treat it like a password.

**Firefox**

1. Press **F12** and open the **Network** tab.
2. Reload the page and use the site.
3. Open the Network toolbar's menu of other actions and choose **Save All as HAR**.

Firefox has no sanitized option: the file keeps cookies and `Authorization` headers. The app
withholds them, but the file on disk still holds them.

Then open the `.har` file in API Archaeologist: drop it on the window or press **Ctrl O**.

## Install

Download `API.Archaeologist_0.1.0_x64-setup.exe` (2.6 MiB) from the
[v0.1.0 release](https://github.com/asparagusD/api-archaeologist/releases/tag/v0.1.0). Its SHA-256
checksum is `4c0fc4568e749025a8e9756ad1b42783a1a2ee73fe5be2b1af1d878090c57f5e`; check it with
`Get-FileHash` in PowerShell before you run it. To build it yourself, see
[build from source](#build-from-source).

The installer puts the app in `%LOCALAPPDATA%\API Archaeologist` for your user account only, adds
a Start-menu shortcut and needs no administrator rights. `/S` installs silently. To remove it,
run `uninstall.exe` in that folder (`/S` for silent); the installer also registers an uninstall
entry for Windows Settings › Apps.

The installer is not code-signed, so Windows SmartScreen may show **Windows protected your PC**
when you run it. Choose **More info**, compare the file's checksum with the one on the Releases
page (`Get-FileHash` in PowerShell), then choose **Run anyway**.

The app needs Microsoft's WebView2 runtime. Windows 11 includes it, and Windows 10 receives it
through Windows Update. Only if it is missing does the installer download Microsoft's WebView2
setup and run it; the app itself never downloads anything.

## Build from source

Prerequisites (Windows 10 or 11, x64):

- Node.js 22.18 or later (the scripts use Node's built-in TypeScript support)
- Rust (stable, MSVC toolchain) through [rustup](https://www.rust-lang.org/tools/install)
- [Microsoft C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) with
  **Desktop development with C++**
- Microsoft Edge WebView2 (already part of Windows 10 1803 and later)

```powershell
npm install
```

| Command | What it does |
|---|---|
| `npm run dev` | The app in a browser at `http://localhost:1420` (exports download as files) |
| `npm run tauri dev` | The desktop app with live reload |
| `npm run tauri build` | The release build, with the installers under `src-tauri/target/release/bundle/` |
| `npm run verify` | Every standard check: lint, typecheck, tests, formatting, Rust format and lint, repo graph |
| `npm run analyze -- <file.har>` | Runs the engine from the command line and prints the session summary and endpoints as JSON; `--summary` prints a table instead, `--explain "GET /orders/{id}"` the rules and find numbers behind a candidate, and `--out <folder>` writes the export files |

`npm run e2e` (browser end-to-end tests) and `npm run shots` (screenshots) drive Microsoft Edge.

## What the exports contain

The Export dialog writes one set of files per origin (scheme, host and port), named from the
host, with the scheme and port added when they are not the defaults: for example
`api.example.com.openapi.json`, `api.example.com.openapi.yaml` and `api.example.com.md`. On the
desktop you choose where each file goes in the system save dialog; in the browser they are
downloads.

By default an export holds structure: endpoints, parameter names, types and schemas. **Include
observed values** adds example values that are not secret; it is off every time the dialog
opens. Withheld values stay `[REDACTED]` either way. Static assets and preflight requests are
left out unless you include them.

**OpenAPI 3.1.** `info.description` says the document describes one capture, not the API's
rules. There is no `securitySchemes`, no `default` response and no endpoint the capture does not
show. Every operation, parameter, response and schema carries an `x-archaeologist` object with
its evidence:

```json
"x-archaeologist": {
  "classification": "inferred",
  "indicator": "Inferred from multiple samples",
  "observations": 2,
  "rule": "F2-template",
  "support": 2,
  "outOf": 2,
  "findNumbers": [8, 9]
}
```

| Field | Meaning |
|---|---|
| `classification` | `observed` or `inferred` |
| `indicator` | The evidence level shown in the app: Observed once, Observed multiple times, Inferred from multiple samples or Uncertain |
| `observations` | How many entries this claim rests on |
| `rule`, `support`, `outOf` | For an inferred claim: the rule that produced it and its `k of n` support |
| `findNumbers` | The HAR entries it came from (the first 20; `findNumbersOmitted` counts the rest) |
| `presence` | For a parameter or property: in how many samples it appeared |

`info.x-archaeologist` records the policy version, the entry counts and what was left out and
why. The YAML file is the same document.

**Markdown.** One file per origin: how to read the document, an overview, base URLs, then each
endpoint with its description, path and query parameters, request headers, request body,
responses and observed examples, each claim labelled with its evidence level.

## Security model

- **The capture stays in memory.** The file is read only while it is open, analysed in a
  separate worker, never cached or saved by the app, and discarded when you import another file
  or close the app. The only thing the app stores is your theme choice.
- **The app makes no network requests.** Its content security policy allows only the app itself
  and the desktop shell's local channel. No telemetry, updater, analytics or remote font.
  Requests from the capture are never replayed.
- **What WebView2 does on its own.** The window is drawn by Microsoft's WebView2 runtime, which
  the app cannot fully control:
  - While the app ran in our tests, WebView2 held HTTPS connections to Microsoft addresses from
    the moment it started, before any file was opened. The app's own page made no requests.
  - If the display process crashes (for example when a very large file runs it out of memory),
    WebView2 writes a crash dump that can contain parts of the open capture. The app tells
    WebView2 not to send crash reports to Microsoft, and it deletes the dumps when you close the
    app, or at the next start if a dump was still in use. In our test no crash report
    connection was made.
  - WebView2 keeps its data folder, `%LOCALAPPDATA%\dev.apiarchaeologist.app` (its cache and
    your theme choice). Uninstalling leaves it; delete it yourself to remove it.
- **Values that match the redaction rules are withheld everywhere.** `Authorization`,
  `Proxy-Authorization`, `Cookie` and `Set-Cookie` values; every cookie value; names that contain
  words such as `token`, `password`, `secret`, `session`, `apikey`, `otp` or `signature`; values
  shaped like JWTs, bearer tokens or known API-key prefixes; user names and passwords inside
  URLs; and opaque path segments, shown as `REDACTED-1`, `REDACTED-2`. This applies to the
  screen, the exports, error messages and logs.
- **One value at a time.** "Reveal original value" shows a single withheld value after a
  deliberate hold, or Enter and a confirmation. It hides after 10 seconds (the timer pauses
  while you point at it or focus it, and **Keep shown** stops it), when you move to another
  endpoint or when the window loses focus, and it is never stored or copied.
- **Captured content is text.** HTML or script in a response is shown as text and never run;
  URLs are not links. Control and bidirectional characters are shown as visible escapes, so a
  path cannot pretend to be another.
- **The app writes only where you choose**, one file per save dialog. It cannot open, change or
  list other files.
- **Not covered.** Anyone who can run programs as you can read the HAR file itself, and the
  exported files belong to you once saved. Treat a HAR like a password.

Details, with the test or check behind each mitigation: the
[threat model](docs/architecture/THREAT_MODEL.md).

## Known limitations

- **One capture is one session.** Endpoints, parameters and fields that the session did not use
  are absent. `required` needs at least two samples; a single sample is reported as present, not
  required.
- **Text slugs are not merged.** `/products/2025/special` and `/blog/hello-world` stay literal;
  only numbers, UUIDs, hashes and similar identifiers become `{parameters}`, and some need two
  differing samples first.
- **GraphQL and WebSocket are analysed only as plain HTTP.** GraphQL operations sent to one URL
  are merged into one endpoint, and WebSocket messages are not read. The app labels this traffic,
  counts it, and leaves it out of every export (ADR-0042).
- **Number precision.** JSON numbers are read as 64-bit floating point: integers beyond 2^53
  lose digits (still typed `integer`) and fractions finer than a double vanish. The body view
  shows the captured digits unchanged.
- **Sizes.** Files above 500 MB are refused. Above 100 MB the file is read with a warning, and on
  a machine with little memory it may run out: the window then shows an error page whose
  Refresh returns to an empty app. Nothing is lost except the open capture.
- **Bodies.** Form fields are not turned into typed parameters, multipart file parts are not
  reported, and base64-encoded bodies are shown as binary.
- **Search** of an endpoint with more than 49 distinct original paths runs in the worker and
  can take a moment; the first such search after an import indexes every path (about half a
  second for 150,000 paths, measured on a desktop CPU) (ADR-0043).
- **Exporting the original values of withheld fields is not offered.** Values the redaction
  rules detect are always `[REDACTED]` in exports.
- **Not verified:** Windows 10 (the app was tested on Windows 11), Narrator speech, the title
  bar at 150 % display scaling, Alt+1…7 typed on the OS keyboard in the desktop window (checked
  in the browser and through WebView2 key events), the reveal hiding when you switch to another
  application (checked in the browser), and a run with the network adapter switched off (the
  release app was run with WebView2's network set to offline instead, and no request left the
  machine). Details: [test report](docs/TEST_REPORT.md), "Remains unverified".

## Documentation

- [Architecture](docs/architecture/ARCHITECTURE.md): modules, the worker boundary, budgets
- [Data model](docs/architecture/DATA_MODEL.md) and its policy table
- [Threat model](docs/architecture/THREAT_MODEL.md) and its verification for v0.1.0
- [Test strategy](docs/architecture/TEST_STRATEGY.md) and the [test report](docs/TEST_REPORT.md)
- [Decision records](docs/adr/) (ADR-0001 to ADR-0041)
- [Specification](docs/SPEC.md) as changed by [the amendments](docs/SPEC_AMENDMENTS.md)
- [Repo map](docs/repo-graph/REPO_MAP.md): every file, its purpose and its imports
- [Benchmarks](docs/BENCHMARKS.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)

## Licence

API Archaeologist's own code and documentation are under the [MIT licence](LICENSE). The app
ships the same text in `public/licenses/`, and the licence never appears in what the app
exports: an OpenAPI document or Markdown file describes your capture, not this app.

Other content in the repository keeps its own terms:

- The software and fonts the app ships with: see [Third-party notices](THIRD_PARTY_NOTICES.md)
  and the font licences in `public/licenses/`. The font names "Plex" and "Source" are reserved
  by their owners.
- The development skills vendored in `.claude/skills/` and `.claude/agents/`: each folder's
  `LICENSE` and `NOTICE.md` (MIT or Apache-2.0). Within them, the design-taste-frontend
  photographs are under the licences named in its credit files (Unsplash Licence, CC0, CC BY,
  CC BY-SA), and the brand artwork in `stageshow/kit/brands/` remains with its owners.
