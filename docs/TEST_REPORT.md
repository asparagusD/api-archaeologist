# Test report

First written in C9.9b (2026-12-02). Every SPEC §9 item reachable now, the browser end-to-end
scenarios and the desktop check, each with what was actually seen. Results are from runs on the
date above; a PARTIAL row names what is not yet asserted. The last section lists checks that
could not be run, with the reason (mcp-usage skill: never hand a check to the user, never skip
one silently).

Environments:

- **Unit**: `npm run test` (Vitest 5.1, Node 24.14, jsdom for UI), Windows 11 x64: 1,331 tests
  passed, `npm run verify` all 7 steps passed.
- **E2E**: `npm run e2e`: Microsoft Edge (installed, headless, playwright-core) against the
  production build served by `vite preview` under the release CSP.
- **Desktop**: `npm run tauri:dev:cdp` (Tauri 2 dev build, WebView2) on Windows 11 x64, driven
  through WebView2 DevTools (webview-cdp) and the OS (windows-mcp: native dialogs, real keys,
  window resize).

Tested by: Claude (Opus 5.5), automated, in this repository.

## SPEC §9 requirements

Steps for every row: `npm run test`; the tests named are the evidence (file: test name).

| ID | Test | Steps | Expected | Actual | Result | Tested by | Environment |
|---|---|---|---|---|---|---|---|
| 9.1.1 | Valid HAR 1.2 extracts every Feature 1 field | readCapture.test: "reads a valid HAR: entry source, version and creator, no diagnostics"; normalizeEntry.test: each field present, missing, null and wrong-typed | All Feature 1 fields extracted | Passed; `log.browser` and the URL's split parts are not asserted field by field | PARTIAL | Claude | Unit |
| 9.1.2 | Not JSON: invalid HAR with line and column | readCapture.test: "reports invalid JSON with the line and column of the first error"; E2E-02 | Invalid HAR state naming line and column | Passed; e2e showed "line 2, column 10" | PASS | Claude | Unit, E2E |
| 9.1.3 | No `log` or no `log.entries` names the missing part | readCapture.test: "reports a missing or wrong-typed log as not a HAR", "reports missing entries or entries that are not an array as not a HAR"; E2E-03 | Invalid HAR naming the part | Passed; e2e showed "no log object", then "its log has no entries list" | PASS | Claude | Unit, E2E |
| 9.1.4 | Zero entries: no endpoints discovered | App.test: "shows the no-endpoints state for a capture with no entries (SPEC §6.6, §9.1)"; E2E-04 | No endpoints discovered state | Passed in both | PASS | Claude | Unit, E2E |
| 9.1.5 | Missing optional fields import without errors | normalizeEntry.test (field table); normalizeEntry.fixtures.test: "keeps every entry and names each wrong-typed field, mismatch and missing response" | Entries kept | Passed | PASS | Claude | Unit |
| 9.1.6 | Missing request, method or URL, or bad URL: skipped with index and reason | normalizeEntry.fixtures.test: "skips each broken entry with its find number and reason and keeps the rest"; E2E-05 | Skipped, find number and reason shown | Passed; e2e: "10 skipped", 5 groups with find numbers | PASS | Claude | Unit, E2E |
| 9.1.7 | No response: kept, labelled | normalizeEntry.test: "labels status 0 as no observed response" and two more | Kept, "no observed response" | Passed | PASS | Claude | Unit |
| 9.1.8 | Malformed JSON body: kept, labelled, no schema | classifyBody.test: "malformed JSON is kept, labelled and not parsed into anything"; endpointSchemas.test: "malformed JSON bodies are counted, never inferred from"; MessageTab.test: "shows malformed JSON exactly as captured, with a note" | Kept, labelled, no schema | Passed | PASS | Claude | Unit |
| 9.1.9 | Above the size limit: rejected naming the limit | readCapture.test: "refuses a file above the refusal size before parsing, naming the limit"; protocol.test: "refuses a file above the size limit without reading it, naming the limit" | Rejected with the limit | Passed | PASS | Claude | Unit |
| 9.2.1 | Feature 2 normalization examples | group.test: "produces every SPEC Feature 2 example from the spec-examples fixture" | Exactly the listed results | Passed | PASS | Claude | Unit |
| 9.2.2 | Different methods stay separate | group.test: "never groups different methods" | Separate candidates | Passed | PASS | Claude | Unit |
| 9.2.3 | Different hosts or ports stay separate | group.test: "never groups different origins: scheme, port or host" | Separate candidates | Passed | PASS | Claude | Unit |
| 9.2.4 | Query strings do not affect grouping | group.test: "collapses identical requests with the right count; the query string is not part of the key" | One candidate | Passed | PASS | Claude | Unit |
| 9.2.5 | `/users` and `/users/` stay separate | normalizePaths.test: "/users and /users/" | Separate candidates | Passed | PASS | Claude | Unit |
| 9.2.6 | Two placeholders `{id}`, `{id2}` | normalizePaths.test: "names two placeholders {id} and {id2}, left to right (A6, A11)" | `{id}` then `{id2}` | Passed | PASS | Claude | Unit |
| 9.2.7 | Every candidate keeps its original paths | normalizePaths.test: "keeps every original path with its sorted find numbers" | All originals kept | Passed | PASS | Claude | Unit |
| 9.2.8 | Search, method, host filter and sort, alone and combined | selectors.test: "filters by one or more methods and one or more origins, combined with search"; E2E-07 | Expected endpoints | Passed; e2e: all 8, "users" 3, with the second origin 1 | PASS | Claude | Unit, E2E |
| 9.3.1 | Each of the 12 Feature 6 rules | emit.test: "SPEC F6 rules" (rules 1 to 12) | One test per rule | Passed | PASS | Claude | Unit |
| 9.3.2 | One-object and two-sample examples | emit.test: "one object: same schema, but required is withheld after one body", "two samples: active is optional, id and name required" | Exactly the listed schemas | Passed; the one-object test does not assert SPEC's `required` list (withheld by A5 after one body) | PARTIAL | Claude | Unit |
| 9.3.3 | Integer with number gives number; string with integer gives oneOf | emit.test: "11: different types give oneOf; integer with number gives number" | `number`; `oneOf` | Passed | PASS | Claude | Unit |
| 9.3.4 | `null` counts as present for required | emit.test: "9: required when present in every sample (null counts) and in enough bodies" | Present | Passed | PASS | Claude | Unit |
| 9.3.5 | Depth, sample and array limits label and mark Uncertain | emit.test: "a depth cut makes the whole node {} with limit-depth, even beside other types"; endpointSchemas.test: "every node and every required claim of a sampled group is Uncertain with limit-samples" | Stopped, labelled, Uncertain | Passed | PASS | Claude | Unit |
| 9.3.6 | `userId` makes no reference | emit.test: "names like userId create no reference, format, enum or bound" | No relationship | Passed | PASS | Claude | Unit |
| 9.3.7 | Binary and non-JSON never parsed | classifyBody.test: "binary by content type or base64; never decoded or interpreted", "no content type: never parsed as JSON, even when the text is JSON" | "schema inference unavailable" | Passed | PASS | Claude | Unit |
| 9.3.8 | Each Feature 7 indicator under its condition | claim.test: evidenceLevel derivation table; Key.test: "lists the four Feature 7 evidence levels in their exact words and conditions"; E2E-10 | Exactly the four, each under its condition | Passed; e2e listed the four levels | PASS | Claude | Unit, E2E |
| 9.4.1 | §5.2 names redacted in every case variant | names.test: "%s in every case variant, by the header-name rule" and per location | Redacted | Passed | PASS | Claude | Unit |
| 9.4.2 | Query, URLs, form fields, nested JSON, cookies | redact.test, redactJson.test: "hides nested sensitive keys in any case, keeping the layout"; canary views.test | Redacted everywhere | Passed | PASS | Claude | Unit |
| 9.4.3 | `tokenizer` not redacted | names.test: "names that must stay visible" (includes `tokenizer`) | Not redacted | Passed; `token_type` and similar are redacted on purpose (ADR-0007 word match), each recorded with its rule | PASS | Claude | Unit |
| 9.4.4 | No exported file holds a redacted value by default | canary exports.test: "no file or report carries a canary (%o)"; E2E-12 | No secret in any file | Passed; e2e: 3 downloads, no canary | PASS | Claude | Unit, E2E |
| 9.4.5 | Reveal shows one value, not persisted | RevealValue.test: "a full hold asks the worker for that one value…"; revealer.test (store serialized); E2E-08; desktop DT-06 | One value; nothing stored | Passed; e2e and desktop: one value, gone on tab change, not in storage | PASS | Claude | Unit, E2E, Desktop |
| 9.4.6 | Originals option off by default and reset after export | ExportDialog.test: "opens with safe defaults…", "writes the files, lists them, and turns example values off again (A7)" | Off; off again after export | The observed-values option (A7) is off by default and resets: passed, also on the desktop. The §5.3 option to export original secret values does not exist (product gap, C10.7; ADR-0007 partly implemented), so secrets can never be exported, but the option itself is not built | PARTIAL | Claude | Unit, Desktop |
| 9.5.1 | JSON and YAML describe the same document, valid 3.1 | openapiValid.test: "validates as OpenAPI 3.1 in JSON and YAML (includeHidden %s)"; serialize.test: "parses back to an object deeply equal to the JSON one" | Same document, valid | Passed | PASS | Claude | Unit |
| 9.5.2 | Only observed things; no securitySchemes, default, invented bodies | openapi.test: "does not invent authentication…", "does not invent response codes and never adds default", "adds a request body only when one was observed, never required"; traceability.test | Nothing invented | Passed | PASS | Claude | Unit |
| 9.5.3 | Inferred items carry x-archaeologist | openapi.test: "marks inferred information through x-archaeologist and in descriptions"; traceability.test | Classification, indicator, count | Passed | PASS | Claude | Unit |
| 9.5.4 | Markdown skeleton and "nothing observed" | markdown.test: "writes one document per origin with the F9 heading skeleton", "says nothing was observed instead of omitting a section" | Skeleton kept | Passed | PASS | Claude | Unit |
| 9.5.5 | Control characters do not change structure | markdown.test: "keeps every heading, table row and fence intact…"; serialize.test: "round-trips any string as a key and a value (property)" | Structure intact | Passed | PASS | Claude | Unit |
| 9.5.6 | Several hosts need a choice; only that host exported | ExportDialog.test: "with several origins chooses none until the user does (SPEC F8)"; bundle.test: "writes only the chosen formats and origins"; E2E-06 | Choice required; only chosen | Passed; e2e ticked 4 origins, 4 files | PASS | Claude | Unit, E2E |
| 9.6.1 | Malformed, binary, large and deep content imports without crashing | property normalizeEntry.test: "never throws and always returns a well-formed entry or exactly one skip"; fixtures ingest.test (hostile, malformed-entries, messy) | No crash | Passed; no single HAR combines all five kinds | PARTIAL | Claude | Unit |
| 9.6.2 | Near the size limit without freezing the UI | `npm run bench` and chrome-devtools traces at 1, 10, 50, 150 MB; desktop 150 MB with real keys during the import (BENCHMARKS "C11.2") | UI responsive | Up to 150 MB: no UI-thread task of 50 ms (longest 43.9 ms), the desktop window answered Ctrl+L twice mid-import, 0 of 243 OS samples not responding. 400–499.5 MB imported in C2.5b (parse only); the full pipeline near 500 MB was not re-run with frame timing | PARTIAL | Claude | E2E, Desktop |
| 9.6.3 | Captured HTML or script shown as text | E2E-11; MessageTab.test: "says why there is no schema for HTML, and shows the text as text"; tauri-conf.test CSP | Text, never executed | Passed; e2e: the body showed as text, no dialog, no element created | PASS | Claude | Unit, E2E |
| 9.6.4 | No network requests | E2E-13; tauri-conf.test: "connects only to Tauri IPC"; desktop DT-11 | No request off the machine | Passed; e2e: 0 requests off 127.0.0.1; desktop: only localhost:1420 and ipc.localhost | PASS | Claude | Unit, E2E, Desktop |
| 9.6.5 | Works with networking disabled | E2E-13 (requests observed) | Works offline | Requests were observed, networking was not switched off: see "Not verified" | PARTIAL | Claude | E2E |

## Browser end-to-end (`npm run e2e`)

| ID | Test | Steps | Expected | Actual | Result | Tested by | Environment |
|---|---|---|---|---|---|---|---|
| E2E-01 | No HAR imported | Open the app | What a HAR is, how to save one, import action | Drop area with its limits, Choose file, privacy line, three-step how-to | PASS | Claude | E2E |
| E2E-02 | Not JSON | Open `{` "log": oops `}` | Line and column named | "This file is not valid JSON: the first error is at line 2, column 10." | PASS | Claude | E2E |
| E2E-03 | No log, no entries | Open `{}`, then `{"log":{}}` | The missing part named | "no log object", then "its log has no entries list" | PASS | Claude | E2E |
| E2E-04 | Zero entries | Open a HAR with `entries: []` | No endpoints discovered | Heading, "has no entries", Import another file | PASS | Claude | E2E |
| E2E-05 | Skipped entries | malformed-entries; focus "10 skipped", Enter; Escape | Panel with reasons and find numbers | 5 groups, each with reason and find numbers; Escape closed it | PASS | Claude | E2E |
| E2E-06 | Main flow by keyboard | spec-examples; Ctrl+K, type, ↓, Enter; Alt+1..7; Ctrl+E; Space on 4 origins and 2 formats; Enter; Escape | Every step by keyboard | Filter listed 3; seven tabs opened; 4 downloads; focus back on Export | PASS | Claude | E2E |
| E2E-07 | Search, host, sort | spec-examples; filter, origin, sort | Counts narrow as combined | All 8; "users" 3; with origin 1; origin alone 1 | PASS | Claude | E2E |
| E2E-08 | Reveal by keyboard | secrets-everywhere; Request tab; Enter, Enter; Alt+1, Alt+4 | One value; hidden; not stored | Shown, focus on Hide, "1 value revealed this session"; gone after the tab change; not in storage | PASS | Claude | E2E |
| E2E-09 | Unsupported traffic | HAR with a 101 and a /graphql POST | Notice with counts and limits | "2 requests on 2 endpoints use traffic this version does not analyse…" | PASS | Claude | E2E |
| E2E-10 | The Key | Ctrl+L; Full reference; Escape | Popover, page, four levels | Four levels listed; Escape closed the page | PASS | Claude | E2E |
| E2E-11 | Captured markup | hostile; Response tab of each endpoint | Text only | `<script>alert(1)</script><img …>` as text; no dialog; no element | PASS | Claude | E2E |
| E2E-12 | Export without secrets | secrets-everywhere; Ctrl+E; every origin; Download | No canary in any file | 3 files, no canary; example values off by default | PASS | Claude | E2E |
| E2E-13 | No network | Every scenario above | No request off the local server | 0 requests off 127.0.0.1; no console error in any scenario | PASS | Claude | E2E |
| E2E-14 | Accessibility, every screen and state (C11.1) | Light, then dark (reduced motion): empty, not JSON, no endpoints, no selection, diagnostics, the seven tabs, a revealed value, Key popover and page, Export dialog and result, unsupported notice; at each, axe-core 4.14.1 (WCAG 2.0–2.2 A and AA) once animations end, a named-control check, and at 26 of them a Tab walk | No axe violation; every interactive role named; a solid focus ring of at least 2 px at every Tab stop; no trap; focus stays in an open modal dialog | 36 states, 0 violations, 0 unnamed controls, 441 Tab stops each with a ring, no trap, no escape. One recorded exception: reveal bars inside a line of captured text (WCAG 2.5.8 inline exception) | PASS | Claude | E2E |

## Accessibility (C11.1)

What the first audit found and what changed (axe-core 4.14.1 in Edge on the production build;
details in the C11.1a–e commits):

| Finding | WCAG | Where | Fix | Result |
|---|---|---|---|---|
| Accessible name rewords the visible text | 2.5.3 Label in Name (A) | List options, no-selection strata, reveal bars, Schema tree items, Evidence rows, diagnostic find numbers | Named from content: visible words first, the rest as visually hidden text; reveal bar "[REDACTED], Reveal original value" | PASS |
| Text below 4.5:1 | 1.4.3 Contrast (AA) | Code line numbers (2.92:1), the Key's "example" (3.22:1, dark 2.97:1), the Evidence "Reading…" row | `--ink-2`; a token test keeps `--ink-3` for disabled text | PASS |
| Reveal bar 18 px tall in a code line | 2.5.8 Target Size (AA) | Request and Response bodies and heads | None: the inline exception applies (constrained by the text's line height); keyboard reaches it | Exception recorded in `tools/e2e/a11y.ts` |
| Filter count changes silently | 4.1.3 Status Messages (AA) | Sidebar "k of n endpoints" | `role="status"` | PASS |
| Dotted (possibly dynamic) segment has no words | 1.1.1, 1.4.1 | List rows | The row's name says "n segments may be dynamic" | PASS |

Checked and unchanged: import phases and the result are announced by the Key strip's status line;
a failed import is a `role="alert"` banner; toasts are announced politely by Base UI 1.9.0
(context7: Base UI Toast docs); the presence pie and status bar are images with text names; every
line-grammar mark sits beside its level in words or a k/n count.

| ID | Test | Steps | Expected | Actual | Result | Tested by | Environment |
|---|---|---|---|---|---|---|---|
| A11Y-01 | Keyboard-only main flow, accessibility snapshots | playwright MCP, production build: Ctrl+O, choose spec-examples, Ctrl+K, "us", ↓, Enter, Alt+6, Ctrl+E | Every step by keyboard; names read as shown | List options named "GET /users/{id}, 2 requests, status classes 2xx, path Inferred from multiple samples, https://api.example.com:443"; count status "3 of 8 endpoints · 2 origins"; tree items "id, integer, Inferred from multiple samples, present in 2 of 2 objects"; Export dialog with named groups and checkboxes, focus on Close, status line live | PASS | Claude | E2E (MCP) |
| A11Y-02 | Names in the shipped window (UI Automation) | Release exe (`npm run desktop:cdp`); import spec-examples by the file input over WebView2 DevTools; Ctrl+K, ↓; read the UI Automation tree with windows-mcp | The names a screen reader gets match the browser build | Options read in full, e.g. "GET /products/2025/special, 1 request, status classes 2xx, path Observed once, 1 segment may be dynamic, https://paths.example.com:443"; strata buttons "GET /products/{id}, 3 requests"; the filter count and status line are polite live regions; frame buttons Minimize, Maximize, Close named; design/shots/desktop/c11-1-release-list.png | PASS | Claude | Desktop (release) |

## Desktop check (Tauri dev build, Windows 11)

| ID | Test | Steps | Expected | Actual | Result | Tested by | Environment |
|---|---|---|---|---|---|---|---|
| DT-01 | Import spec-examples | Ctrl+O (real key); type the path in the native Open dialog; Enter | Opened | "Opened: 13 entries, 13 kept, 0 skipped."; 8 endpoints | PASS | Claude | Desktop |
| DT-02 | Search and filter by keyboard | Ctrl+K; real keys "u", "s"; ↓; Enter | Filtered; endpoint opened | "us" listed 3; GET /users/{id} opened | PASS | Claude | Desktop |
| DT-03 | Every tab | Alt+1..7 (WebView2 key events); ← → on the tab list (real keys) | Each panel renders | All seven panels rendered; real → moved Parameters to Headers | PASS | Claude | Desktop |
| DT-04 | Export through the Save dialog | Ctrl+E; one origin, JSON; Write 1 file; save into `.cache/check` | File written | "1 file written · saved where you chose"; valid OpenAPI 3.1 file on disk, 6,039 bytes | PASS | Claude | Desktop |
| DT-05 | Overwrite asks first | Same export with JSON and YAML; same name; answer No; Cancel | Windows asks; nothing replaced; export stops | "already exists. Do you want to replace it?"; file timestamp unchanged; "Export stopped · cancelled at the Save dialog · not started" | PASS | Claude | Desktop |
| DT-06 | Reveal by keyboard | Second import (secrets-everywhere); Request tab; real Enter, Enter | One value; hidden on tab change | Value shown, focus on Hide, status "1 value revealed this session"; gone after Alt+1; not in storage | PASS | Claude | Desktop |
| DT-07 | Reveal auto-hide | Reveal; Shift+Tab ×3 (real keys) off the value; wait 11.5 s | Hidden after 10 s | Hidden; status "2 values revealed this session" | PASS | Claude | Desktop |
| DT-08 | Import a second and third file | secrets-everywhere, then messy.har via the native dialog | Everything replaced each time | Filter cleared, 6 endpoints, no secret shown; then "10 diagnostics" | PASS | Claude | Desktop |
| DT-09 | Resize to the minimum | Drag the bottom-right corner far inward | Stops at 1024×640 | Client 1008×631 (1024×640 with the frame); no page scroll; sidebar 280 | PASS | Claude | Desktop |
| DT-10 | Both themes | Theme button: light, then dark, then back to system | Both render at the minimum size | Both rendered; design/shots/desktop/c9-9-minimum-light.png and -dark.png | PASS | Claude | Desktop |
| DT-11 | Console and network | WebView2 console and request list after DT-01 to DT-10 | No error; nothing off the machine | No console message; requests to localhost:1420 (dev modules) and ipc.localhost/save_export only | PASS | Claude | Desktop |
| DT-12 | Recovery from a renderer out-of-memory (ADR-0038), release exe | `npm run desktop:cdp -- --heap-mb 128`, import the 150 MB large-synthetic file, Refresh on the error page, then import spec-examples | No capture text on screen; an empty, working app after Refresh; nothing persisted | WebView2 page "This page is having a problem", "Error code: Out of Memory", one Refresh button (UI Automation), no capture text; after Refresh the empty import screen, empty localStorage, none of the capture's hosts in the page; spec-examples then opened with 8 endpoints; requests to tauri.localhost and ipc.localhost only; no console message; design/shots/desktop/c11-3-oom-error-page.png, c11-3-after-refresh.png | PASS | Claude | Desktop |
| DT-13 | Silent install (ADR-0039), release installer | `API Archaeologist_0.1.0_x64-setup.exe /S` | Per-user install, no UAC prompt, no WebView2 setup on a machine that has it | Exit 0 in 1 s; `%LOCALAPPDATA%\API Archaeologist` holds the exe and `uninstall.exe`; Start-menu shortcut; HKCU uninstall key only (no HKLM); no WebView2 bootstrapper process | PASS | Claude | Desktop |
| DT-14 | Installed app, whole flow (UI Automation) | Launch from the Start-menu shortcut; spec-examples: open an endpoint and all seven tabs; secrets-everywhere: reveal `Location` by keyboard, export three files through the save dialogs | Every step works; fonts and layout intact under the release CSP | Overview, Parameters, Headers, Request, Response, Schema and Evidence rendered; the reveal showed one value with its 10 s timer and hid; three files written; no canary in them; design/shots/desktop/c11-6-installed-overview.png, c11-6-installed-export.png | PASS | Claude | Desktop |
| DT-15 | Network while the installed app runs | `Get-NetTCPConnection` for the app and all its WebView2 processes every 2 s for 3 min | Nothing opened by our page | The renderer owned no socket; the WebView2 browser process held HTTPS to 40.99.10.98 and its network service HTTPS to 150.171.27.11 (both Microsoft), the first from launch, before any import: the runtime's own (THREAT_MODEL T18) | PASS for the page; runtime connections listed | Claude | Desktop |
| DT-16 | Silent uninstall | `uninstall.exe /S` | App, shortcut and key removed | Exit 0; install folder, shortcut and HKCU key gone; the WebView2 data folder `%LOCALAPPDATA%\dev.apiarchaeologist.app` is left (112 MB, three crash dumps from forced out-of-memory runs; the README says so) | PASS | Claude | Desktop |
| DT-17 | Old crash dumps deleted at start (ADR-0040), release exe | Four dumps in `EBWebView\Crashpad\reports`; start the exe | Dumps deleted; Crashpad's own files kept; the window opens | 4 → 0 dumps; `settings.dat` and `metadata` kept; window open; WebView2 158.0.4370.45 with wry's `--disable-features` arguments | PASS | Claude | Desktop |
| DT-18 | Forced out-of-memory with custom crash reporting | `npm run desktop:cdp -- --heap-mb 128`, import the 150 MB file; `Get-NetTCPConnection` every second for 2 min; then close the window | No crash report connection; the dump deleted at exit | Dump written at 05:25:10, renderer gone at 05:25:11; the crash handler opened no connection until 05:26:59 (the unfixed build connected to Microsoft at once); after a normal close the dump was gone | PASS | Claude | Desktop |
| DT-19 | Normal use with the shell-made window | Theme to light, import spec-examples, export one file through `save_export` and cancel the next dialog; restart | IPC, permissions by label and storage unchanged | 8 endpoints; one file saved, the cancel reported ("1 of 3 files written"); the theme was light after the restart, then set back to system | PASS | Claude | Desktop |

## Not verified

| Check | Chunk | Why not run | If it fails | Retry |
|---|---|---|---|---|
| Custom title bar on Windows 10 (drag, resize border, maximize, shadow) | C8.5 | Only a Windows 11 machine is available | `decorations: true` (ADR-0030) | C11 release check |
| Narrator reading the custom window buttons and the C11.1 names | C8.5, C11.1 | Narrator's speech cannot be read back by the tools; the UI Automation names and roles it reads were checked instead (A11Y-02, release build) | `decorations: true` (ADR-0030); rename the element | C11 release check |
| Title bar at 150 % display scaling in the desktop window | C8.5 | Changing the OS scale is a system setting; the WebView2 DevTools endpoint did not answer on the third launch | Fix the bar's sizing | C8.6 screenshots |
| Alt+1..7 from the OS keyboard in the desktop window | C9.9 | windows-mcp sends Alt as AltGr (the page saw `AltGraph`), and SendKeys from a shell does not reach the window; the same shortcuts were verified through WebView2 key events and in Edge | Map the shortcut on `event.code` with `altKey` | C11 release check, by keyboard hook or manual-free automation |
| Reveal hides on window blur in the desktop window | C9.9 | Blurring needs another application in front, and the desktop check may touch only this app; verified in Edge (C9.7b) and by unit test | Listen to the Tauri window focus event too | C11 release check |
| 9.6.2: a HAR near the 500 MB limit keeps the UI responsive | C9.9, C11.2 | C11.2 measured UI frames up to 150 MB, as its brief set; the full pipeline at 400–500 MB was not traced | Move work to smaller worker steps | C11.G |
| 9.6.5: the app with networking disabled | C9.9 | Turning off the network adapter is a system setting outside this repository; the e2e run shows no request leaves 127.0.0.1 | Find the request and remove it | C11 release check |
| `SetWindowPos` below the minimum size | C9.9 | Windows applies `minWidth`/`minHeight` to user resizing only; a program can still set 800×500 (seen in the check). Not a user path | — | — |
