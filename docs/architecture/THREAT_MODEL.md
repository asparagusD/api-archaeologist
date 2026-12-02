# Threat model

What the app protects, where trust changes, what can go wrong and which test or gate proves
the mitigation. Sections refer to `docs/SPEC.md`, A-numbers to `docs/SPEC_AMENDMENTS.md`,
I-numbers to the invariants in `ARCHITECTURE.md`, gates to `docs/PROGRESS.md` (G1 ingest, G2
endpoints, G3 parameters and redaction, G4 schemas, G5 exports, G7 release).

## Assets

| Asset | Why it matters |
|---|---|
| Secrets and personal data in a capture | Session cookies, bearer tokens, API keys, passwords, emails and names; a HAR is a full copy of a logged-in session (§5) |
| The user's file system | The desktop app can write files; a compromised page must not write anywhere else (Feature 8) |
| Trust in the exported documentation | People build integrations from it; a guess presented as fact costs real time (§1.2) |

## Trust boundaries

```mermaid
flowchart LR
  file[/"HAR file: hostile, secret"/] -- "B1: File → worker (limits, parsing)" --> wk["Engine worker: raw values"]
  wk -- "B2: worker → UI (Safe only, A13 reveal)" --> ui["UI: Safe view-models"]
  ui -- "B3: UI → file system (save dialog, one write)" --> fs[("User-chosen file")]
  ui --x|"B4: app → network (closed)"| net(("Network"))
  wk --x|"B4"| net
```

- **B1** turns hostile bytes into bounded structures: every limit in the policy table applies
  here, before any value is trusted to be small, shallow or well-formed.
- **B2** is the redaction boundary (I2): only `SafeText` and numbers cross, except one
  `RevealedValue` per deliberate reveal.
- **B3** is the only write: a path the user picked in the native dialog, bytes from the export
  encoders.
- **B4** is closed by three layers: no network code, CSP `connect-src` limited to Tauri IPC
  (A12), no network-capable Tauri plugin (I3).

What Tauri gives us (checked in context7, tauri.app security and config reference): plugin
commands are blocked unless a capability grants them; a capability applies only to the listed
windows and to remote URLs only if `remote` is set (we never set it); capability files in
`src-tauri/capabilities` are enabled automatically unless `tauri.conf.json` lists capabilities
explicitly (we list them, so a stray file grants nothing); CSP is enforced only when configured,
and Tauri adds hashes and nonces for bundled scripts; `devCsp` is separate from the release
`csp`; `freezePrototype` and the asset protocol are off by default (we turn
`freezePrototype` on and leave the asset protocol off). C2.2 writes these settings.

## Threats

| Id | Threat | Concrete example | Mitigation in the design | Proof |
|---|---|---|---|---|
| T1 | Script or HTML in a captured body | A `text/html` response holding `<script>` or `<img src=x onerror=...>` | Captured text reaches the DOM only as React text nodes; no `innerHTML`, `dangerouslySetInnerHTML`, `eval` or `new Function` (lint + verify grep); no Markdown or SVG rendering of capture text; CSP blocks inline script (§5.4) | `hostile-markup` fixture: e2e asserts no element, dialog or console error is created; G1, G7 |
| T2 | Prototype-polluting keys | JSON body `{"__proto__":{"admin":true}}`; query parameter named `constructor` | Capture-keyed collections are `Map` or `Object.create(null)`; schema and OpenAPI objects keyed by capture names are built null-prototype and serialized by own keys; `freezePrototype` on in the webview | `hostile-keys` fixture: after the full pipeline `({}).admin === undefined` and the export contains the keys literally; G4, G5 |
| T3 | Deeply nested JSON | A body of 100,000 `[` characters; a HAR nested 10,000 levels | Linear, iterative depth pre-scan before any `JSON.parse` (file: `maxHarDepth`, body: `maxBodyJsonDepth`); every recursive walk capped by policy (untrusted-input rule 4) | `deep-nesting` fixtures at limit, limit + 1 and 100,000: diagnostic, no crash; G1, G4 |
| T4 | Oversized files and bodies | A 600 MB file; a 50 MB response; 200,000 entries | `File.size` checked before reading; body size checked before parsing; analysis only in the worker; above the measured supported size the user is warned first (ADR-0003); out-of-memory ends the worker and the UI reports it, or, if it takes down the renderer, WebView2 shows its own value-free error page whose Refresh returns to an empty app (ADR-0038); view payloads are paged and capped (`view.*` policy) | Size-limit tests with generated files (never committed); parse-memory spike in C2.4; benchmark runs in C3 and C11.2; G1 |
| T5 | Slow regular expressions | A 1 MB header value of `a` repeated with a final `!` against a value pattern | Only anchored patterns with bounded repetition and no nested quantifiers, all in the policy file (untrusted-input rule 5); no regex built from capture text | Every policy pattern runs against 1 MB adversarial strings within a time budget; G3 |
| T6 | Secret leakage | A bearer token shown in the UI, exported, logged, in an error message, in a snapshot, or copied | UI: Safe types and the projection (I2). Export: same projection, opt-in originals reset after each export (§5.3). Logs: no `console` in `src/`, value-free diagnostics. Thrown messages: the worker handler replaces any error with a code. Snapshots: built from Safe outputs only. Clipboard: copy actions take `SafeText`; a revealed value has no copy action | Canary harness: canary values in fixtures must not appear in any worker message, export, log, error, snapshot file or clipboard write; G3, G5, G7 |
| T7 | Injection into exports | A value `x\n## Endpoints`, a table cell with `\|`, a YAML value `a: b\n- c`, `<img onerror>` in Markdown viewed on a code host | JSON via `JSON.stringify`, YAML via the `yaml` library's serializer with YAML 1.1-compatible quoting (ADR-0020, `serialize.ts`), Markdown via one encoder that escapes structure and HTML characters and picks fences longer than any backtick run; never string concatenation (§5.4, untrusted-input rule 8) | `injection` fixture: each export is parsed back and its structure equals the golden structure; G5 |
| T8 | Unsafe export file names from a host | Host `[::1]:8443`, a 300-character name, `con` (a Windows device name), punycode | Names are a slug: lower-case `[a-z0-9.-]` with other characters replaced, length capped, Windows device names prefixed, fixed suffix; the user still chooses the folder and name in the save dialog | Unit tests with hostile hosts; desktop check of the dialog default name; G5 |
| T9 | Spoofing with control or bidirectional characters | A path containing U+202E so `/user/txt.exe` reads backwards; zero-width spaces making two paths look equal | Control, bidi and zero-width characters are made visible (`\u202E`) in `SafeText` and escaped in exports (untrusted-input rule 6) | `spoofing` fixture: UI text and exports show the escapes; G3, G5 |
| T10 | Data from one capture in the next session | Endpoint list still showing capture A after importing B; a late answer from A's worker | A new import terminates the old worker; every message carries a session id and stale ones are dropped; UI state resets per session; no `localStorage`, IndexedDB or cache API in `src/` (§5.1), except the theme preference: one key, `light` or `dark`, never capture data (ADR-0027) | e2e: import A then B; A's canaries absent from DOM and messages; G3 |
| T11 | Accidental network access | A remote font, a remote source map, an analytics or update library, the dev server's socket in a release | Fonts and assets bundled (§5.1); no remote `sourceMappingURL`; no telemetry or updater dependency; CSP without remote origins (A12); verify greps for `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon` | Chrome DevTools network list empty during import, view and export; release build run with networking disabled (§9.6); G1–G7 |
| T12 | Supply chain | A compromised npm or crate release; an install script; a vendored skill shipping a hook | Lockfiles; exact versions at least two weeks old, maintained, licence recorded (constraint 8); install scripts reviewed when a dependency is added; skills and MCP servers are development tools only, pinned and hashed (`skills-lock.json`, `docs/MCP.md`), hooks reviewed (the taste skill's Stop hook was removed in C0.2) | Dependency review in each ADR that adds one; CI audit (C2.6); G7 security review |
| T13 | Over-claiming | `required: [email]` from one sample; a guessed `securitySchemes`; `/orders/2025` merged into `/orders/{id}` | Claims with provenance and derived levels (I1); weaker reading on doubt; policy-only thresholds; no security scheme (A8), no `default` response, required needs 2 samples (A5); UI copy never upgrades a claim | Golden exports and rule tests for every F2, F6 and F8 "must not"; G2, G4, G5 |
| T14 | A script in the page abusing native commands | Injected script rewriting an exported file, or writing elsewhere | T1 mitigations first; no fs plugin: the only write is the `save_export` command, which opens the native dialog for every call and never returns the path (ADR-0002); no shell, opener, http or updater plugin; window-control permissions only if the custom title bar ships, which amends this row first (ADR-0008); window-level drop handling so a stray drop cannot navigate the page | Capability file test (exact permission list); desktop check that each export shows the dialog; G7 |
| T15 | A revealed secret left on screen | A user reveals a token and shares their screen later | Reveal is per value, hidden on leaving the endpoint and after `reveal.autoHideSeconds`, never persisted (§5.3, A13) | Unit and e2e tests of the hide triggers; G3 |
| T17 | A development debug channel reaches a loaded capture | During a desktop check the WebView2 DevTools endpoint is open; another local process or a browser tab tries to read the page or run script in it | Development only (ADR-0011): no plugin, socket or global object in any build; the port is opened by `npm run tauri:dev:cdp` / `desktop:cdp` for that one process (never user-wide), on 127.0.0.1, and closed with the app; WebView2 rejects handshakes with a web `Origin` (403); synthetic fixtures only while it is open; out of scope: a malicious local process (as for the HAR file itself) | C2.7 spike: loopback-only listener, 403 for web origins; launcher test (port set on the child only); config tests: no bridge crate or plugin, `withGlobalTauri` false |
| T16 | A secret inside a URL path, userinfo or URL-valued header | `/password-reset/<token>` seen once; `https://user:pw@host/`; a token in `Referer` or `Location`; `;jsessionid=` | Userinfo always redacted; value patterns on every segment; opaque literal segments withheld as `REDACTED-<n>` numbered per origin; path parameters follow the name terms; applied to every URL-valued field (A20, ADR-0009) | `secrets-everywhere` canaries in each of these places, slug fixture stays literal, path-key collision test; G3, G5 |

## Out of scope

- **A malicious local user.** Anyone who can run code as the user can read the HAR file
  directly; the app adds no protection against that.
- **Memory forensics.** Raw values live in worker memory during a session; a terminated worker's
  memory is released, not wiped.
- **Bugs in the webview.** WebView2 and its updates are Microsoft's; we rely on its sandbox and
  CSP enforcement.
- **The HAR file on disk and the exported files after saving.** They belong to the user.

## Security model (README summary)

> **How API Archaeologist handles your capture**
>
> - **Nothing leaves your computer.** The app makes no network requests: no telemetry, no
>   updates, no accounts, no AI. Its content security policy blocks outbound connections, and
>   fonts are bundled.
> - **Your capture stays in memory.** It is read only while open, never cached or saved by the
>   app, and discarded when you import another file or close the app.
> - **Secrets are hidden by default.** `Authorization`, `Cookie` and similar headers, and fields
>   such as `password` or `token`, show as `[REDACTED]` everywhere, including exports. You can
>   reveal one value at a time; it hides itself again.
> - **Exports hold structure, not your data.** By default they contain endpoints, parameter
>   names, types and schemas. Example values are opt-in, and original secrets need a second,
>   separate opt-in that resets after each export.
> - **Captured content is treated as text.** HTML or script in a response is shown as plain
>   text and never run; URLs are not clickable; requests are never replayed.
> - **Facts and guesses are labelled.** Everything is marked Observed or Inferred with the
>   number of samples behind it. One capture shows what one session did, not what the API
>   guarantees.
> - **The app writes only where you choose**, through the system save dialog.
> - **Not covered:** anyone with access to your account can read the HAR file itself; treat it
>   like a password.
