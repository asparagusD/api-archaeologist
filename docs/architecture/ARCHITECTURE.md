# Architecture

API Archaeologist reads one HAR file chosen by the user, analyses it entirely inside a Web
Worker on the user's machine, shows redacted results in a React UI and writes OpenAPI and
Markdown files only where the user chooses (SPEC §1, §2.1). Raw capture values never leave the
worker except one value the user deliberately reveals (A13) and original values in an export the
user explicitly opts into (§5.3); nothing ever leaves the machine
(§2.2, §5.1). Section and feature numbers refer to `docs/SPEC.md`; A-numbers to
`docs/SPEC_AMENDMENTS.md`; constraints to CLAUDE.md.

## Context

```mermaid
flowchart LR
  user([User]) -- "picks or drops" --> har[/".har file (untrusted, secret)"/]
  har -- "File object" --> app["API Archaeologist (local)"]
  user -- "reads redacted results" --> app
  app -- "save dialog, user-chosen path" --> out[/"openapi.json, openapi.yaml, docs.md"/]
  app --x|"no connections: CSP, no network code (§5.1, A12)"| net(("Network"))
```

## Containers

```mermaid
flowchart TB
  subgraph shell["Tauri shell (Rust)"]
    win["Window + CSP + capabilities"]
    dlg["save_export: dialog + one write"]
  end
  subgraph webview["WebView2 page"]
    ui["UI thread: React + state (Safe only)"]
    client["worker client (only Worker constructor)"]
    port["platform port: Tauri | browser adapter"]
    subgraph wk["Engine worker (one per capture)"]
      eng["engine (pure TS) + EvidenceStore"]
    end
  end
  cli["CLI harness (Node, dev only)"] --> eng
  ui --> client -- "postMessage: File in, Safe out" --> wk
  ui --> port --> dlg
```

| Container | Responsibility | Must never |
|---|---|---|
| Tauri shell | Window, CSP (A12), capability list, one `save_export` command that opens the save dialog and writes once, never returning the path (§3.1, ADR-0002) | Read a HAR, analyse, persist anything, load fs/http/shell/opener plugins |
| UI thread | Render Safe view-models, keyboard and pointer input, search/filter/sort over Safe rows (Feature 3, §6) | Parse capture data, hold raw values (except a `RevealedValue`, A13), render captured text as markup (§5.4) |
| Engine worker | Own the Capture and EvidenceStore, run the pipeline, answer queries, build export bytes (§7) | Touch DOM, network or Tauri; post a raw value (except A13) |
| Platform port | `saveFile(name, filters, bytes)` behind one interface (Feature 8, A10) | Read files, open URLs, expose a general file system |
| CLI harness | `npm run analyze` runs the engine in Node on synthetic fixtures for tests and benchmarks | Ship in the app; print raw values |

> **Tradeoff: analysis in a worker, not in Rust.** Gain: one language for engine, tests and
> CLI (§3.1 requires TS); the UI stays responsive (§5.4, §6.5); a terminated worker frees its
> whole heap. Pay: memory limits of a JS heap for big files (A17); data crossing threads is
> copied. Checked (context7, MDN): `postMessage` copies by structured clone and `File` is a
> structured-cloneable type; Vite emits `new Worker(new URL(..., import.meta.url),
> {type:'module'})` as its own chunk and needs literal options.

> **Tradeoff: read through the File API, not the Rust file system.** Gain: the shell needs no
> read permission; the same code runs in a browser (A10); the worker reads the bytes itself, so
> the file never passes through the UI thread. Pay: Tauri's drag-and-drop handler must be off.
> Checked (context7, tauri.app config reference): `dragDropEnabled` defaults to true and gives
> only paths; disabling it is required for HTML5 drag and drop on Windows (gives `File`).

## Pipeline

Every stage is a pure function returning `{ value, diagnostics }`. Input problems become
value-free diagnostics with a find number (A9) and reason; a stage never throws for bad input.
A thrown error is a bug: the worker's message handler catches it and reports a value-free
internal error; the UI stays usable.

| Stage | Input → output | On bad input | Serves |
|---|---|---|---|
| read | `File` → text | Over `limits.fileRefuseBytes` (500 MB): fatal, naming the limit; over the measured `supportedFileBytes`: warn and ask to continue; read error: fatal | F1, §5.4, A17, ADR-0003 |
| validate | text → HAR root | String-aware depth pre-scan first; not JSON (line, column from our own scanner, never the engine message), no `log`, no `log.entries`, too deep: fatal `InvalidHar`; the text is released after parsing | F1, §6.6, ADR-0003 |
| normalize | HAR entries → `Entry[]` + skipped | Wrong types count as absent, never coerced (ADR-0004); missing request/method/url, bad URL: entry skipped with find number; body kinds (json, malformed-json, text, binary, not-captured, too-large, too-deep) | F1, F5, A4, A9 |
| classify | `Entry` → traffic class + sensitivity marks | Unknown signals → `api`; marks never change a value | A3, §5.2, A14 |
| group | `Entry[]` → `EndpointCandidate[]` | Doubt keeps paths separate; N1, N2, N4, N3 in that order | F2, A1, A6, A11, A19, ADR-0005 |
| parameters | candidate → parameter claims | Unparseable value → `string` | F4, A16 |
| schemas | JSON bodies → schema claims per (direction, status, media type) | Limits → `{}` + Uncertain; mixes → `oneOf` | F6, A2, A5, ADR-0006 |
| redact | claims + marks → Safe view-models | Unknown → redacted; word-match names, all cookies; userinfo and opaque path segments in every URL-valued field | §5.2, §5.3, A13, A14, A20, ADR-0007, ADR-0009 |
| view / export | Safe → list/detail messages; Safe → OpenAPI object → JSON, YAML, Markdown encoders → bytes | Encoder escapes all captured text | F3, F7, F8, F9, §5.4, A7 |

Redaction is a projection, not a mutation: classify marks what is secret early, so schemas can
use a secret's type (§5.2), and the projection at the boundary is the only constructor of Safe
data.

> **Tradeoff: mark early, project late.** Gain: one place produces Safe data, so one test
> suite and the canary harness cover every exit; reveal and the include-originals option read
> the untouched raw value. Pay: raw values stay in worker memory for the session.

## Invariants

**I1 Evidence integrity.** Every value shown or exported is a Claim: observed (with find
numbers) or inferred (rule id, k of n); its indicator is derived from that, never scored
(§1.2, F7, constraints 1, 2, 6).
- *Why users care*: they build integrations from the export; one invented field costs hours.
- *Enforced by*: view-model and export builders accept only `Claim<T>`; thresholds only in the
  policy file; weaker reading on doubt; deterministic ordering; evidence-integrity skill.
- *Tested at*: G2 (grouping), G4 (schemas), G5 (exports), G0 consistency.

**I2 Redaction boundary.** Raw capture values exist only in the worker. Everything posted to
the UI or written to an export is Safe, except a `RevealedValue` (A13) and the opt-in secrets
export (§5.3) (§5.2, constraint 4).
- *Why users care*: a HAR holds live session cookies and tokens; a screenshot or shared export
  must not leak them.
- *Enforced by*: branded `Safe` types; a message protocol typed with Safe payloads only; the
  projection as the only Safe constructor; no capture value in logs or errors.
- *Tested at*: G3 (canary harness over UI messages, exports, logs), G5, G7 security review.

**I3 Network silence.** The app opens no connection (§2.2, §5.1, constraint 5).
- *Why users care*: captures describe private systems; local-only is the reason to trust it.
- *Enforced by*: no network API in `src/` (verify grep), CSP with IPC-only `connect-src`
  (A12), no fs/http/shell/opener plugin in capabilities, fonts bundled.
- *Tested at*: G1 onwards (network request list empty during import and export), G7 on the
  release build with networking disabled (§9.6).

## Layer rules

Code flows ui → state → worker client → worker → engine; platform sits beside ui. Enforced by
`tools/repo_graph/rules.json` through `npm run graph:check`:

1. `src/engine/**` imports no React, React DOM, `@tauri-apps/*`, `node:*`, and nothing from
   ui, state, worker or platform.
2. Only `src/platform/tauri.ts` imports `@tauri-apps/*`.
3. `src/ui/**` and `src/state/**` import from the engine only type-only imports of
   `src/engine/view/types.ts`, and from the worker only type-only imports of
   `src/worker/client.ts` and `src/worker/protocol.ts` (ADR-0017).
4. Only `src/worker/client.ts` constructs a `Worker`.

## Session lifecycle

```mermaid
sequenceDiagram
  participant U as UI
  participant C as worker client
  participant W1 as worker (capture 1)
  participant W2 as worker (capture 2)
  U->>C: import(file 1)
  C->>W1: new Worker; {session 1, import, File}
  W1-->>C: progress (real stage counts), ready(summary Safe)
  U->>C: list / detail / reveal / export
  C->>W1: query {session 1}
  W1-->>C: Safe answer
  U->>C: import(file 2)
  C->>W1: terminate()
  C->>W2: new Worker; {session 2, import, File}
  W1--xC: late message for session 1: dropped
```

One worker per capture, at most one alive (ADR-0001). A second import terminates the old worker
and drops every reference to it before the new one is created; termination discards its whole
heap, so no state, cache or raw value from one capture can reach the next, and memory returns
without relying on our own cleanup. Every message carries a session id and a request id; the
store applies a reply only if its session is current and it answers the latest request of its
kind and target (ADR-0008). A crashed worker (for example out of memory, A17) reports a
value-free error and the UI offers a new import; if an out-of-memory takes down the whole
renderer, WebView2 shows its own value-free error page and its Refresh returns to an empty app
(ADR-0038, verified on the release exe in C11.3).

> **Tradeoff: terminate, never reuse.** Gain: isolation and memory release by construction.
> Pay: worker start-up per import (tens of milliseconds, to be measured).

## Ports and adapters

The platform port is one interface: `saveFile({ suggestedName, filters, bytes })` returning
saved, cancelled or a value-free error. Opening needs no port: both builds use the File API.
If the custom title bar ships (ADR-0008), its window controls are added to this port, because
only `src/platform/tauri.ts` may import `@tauri-apps/*` (layer rule 2).

| Adapter | How it saves | Used by |
|---|---|---|
| Tauri (`src/platform/tauri.ts`) | `invoke('save_export', …)` with the bytes; Rust opens the dialog and writes; no path returned | Desktop app |
| Browser (`src/platform/browser.ts`) | Blob + object URL + download, which the browser confirms | Dev server, Playwright, e2e, MCP checks |

The browser build exists so every behaviour except the shell can be tested automatically in
Chromium, the engine WebView2 uses (A10). Desktop-only parts (window, dialog, capabilities) are
covered by the desktop check (mcp-usage skill).

> **Tradeoff: one Rust `save_export` command (ADR-0002).** Gain: the user picks every path
> (Feature 8); every write needs a fresh dialog; the page never holds a writable path; no fs
> plugin. Pay: a few dozen lines of Rust that do file access only. Checked (context7,
> plugins-workspace v2 `dialog/src/commands.rs`): the JS `save()` would add the chosen path to
> the fs scope for the rest of the run, which is what this avoids; the Rust dialog API offers
> `blocking_save_file()`. Not checked: whether app commands need an ACL entry (C2.2).

## Performance budgets

Targets to be measured in `docs/BENCHMARKS.md` (C3, C11.2); none is a claim yet.

| Budget | Target | Cost sits in |
|---|---|---|
| Import of a 50 MB capture to first list | ≤ 5 s | worker: read, parse, group |
| UI main-thread task during import | ≤ 50 ms each | UI: progress rendering only |
| Search/filter keystroke to updated list (2,000 endpoints) | ≤ 50 ms | UI: filter over Safe rows, virtualized list |
| Open endpoint detail | ≤ 100 ms | worker query + structured clone |
| Export of 500 endpoints, all three files | ≤ 2 s | worker: builders and encoders |
| Worker peak memory | ≤ 6 × file size | worker heap (A17) |
| Cold start to empty state | ≤ 2 s | shell + bundle size |

> **Tradeoff: search in the UI, not the worker.** Gain: no round trip per keystroke. Pay: the
> list's Safe rows (redacted paths) live in UI memory. Rows carry at most
> `view.maxSearchPathsPerRow` original paths; a row with more is also searched by the worker
> (`search` request, debounced), and detail pages its originals (DATA_MODEL, G0 review).

## Not built (SPEC §10)

| Item | Why not |
|---|---|
| Live crawling, browser instrumentation | The app reads a finished capture; it never drives a browser |
| Request replay, fuzzing | Would send traffic (§2.2) and act on systems the user may not own |
| Authentication bypass, vulnerability scanning | A documentation tool, not a security tool (§1.3) |
| GraphQL introspection, WebSocket analysis, gRPC | Labelled `unsupported` (A3); analysing them needs different models |
| Pagination discovery, relationship detection | Inference beyond the evidence (constraint 1) |
| AI-generated descriptions | LLMs are banned (§2.2) and would invent text |
| Cloud sync, collaboration, hosted documentation | No backend, no account, no network (§2.2) |
| Version comparison | Out of scope; one capture at a time |
