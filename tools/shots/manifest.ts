// What `npm run shots` captures (C8.6b): every lab page and every app screen, in both themes, at
// the two handoff sizes; the "Details" views at 4x zoom; and the small set copied into
// docs/screenshots/ for review in diffs. Pure data, so tests can check it without a browser.

export const THEMES = ["light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

export const SIZES = [
  { name: "1280x800", width: 1280, height: 800 },
  { name: "1024x640", width: 1024, height: 640 },
] as const;

/** A file the screen opens before the shot: a committed fixture, or text made on the spot. */
export type ImportFile = { fixture: string } | { name: string; text: string };

export interface Screen {
  id: string;
  path: string;
  /** Opened through the file input; the shot waits for `waitFor` to be visible. */
  importFile?: ImportFile;
  waitFor: string;
  /** Clicks after the screen is ready (an endpoint, then a tab), each with its own wait. */
  then?: readonly { click: string; waitFor: string }[];
}

export const LAB_PAGES = ["tokens", "grammar", "controls", "overlays", "motion", "shell"] as const;

/** Import screen states drawn in the lab from sample props (src/lab/ImportLab.tsx). */
export const IMPORT_LAB_STATES = [
  "empty",
  "over",
  "not-a-har",
  "too-large",
  "running",
  "grouping",
] as const;

export const SCREENS: readonly Screen[] = [
  ...LAB_PAGES.map((p) => ({
    id: `lab-${p}`,
    path: `/lab.html#${p}`,
    waitFor: p === "shell" ? ".shell" : ".lab main",
  })),
  ...IMPORT_LAB_STATES.map((s) => ({
    id: `lab-import-${s}`,
    path: `/lab.html#import/${s}`,
    waitFor: s === "running" || s === "grouping" ? ".phases" : ".dropzone",
  })),
  { id: "app-empty", path: "/", waitFor: ".dropzone" },
  {
    id: "app-imported",
    path: "/",
    importFile: { fixture: "spec-examples" },
    waitFor: ".no-selection",
  },
  {
    id: "app-endpoint",
    path: "/",
    importFile: { fixture: "spec-examples" },
    waitFor: ".endpoint-option",
    then: [{ click: ".endpoint-option", waitFor: ".overview" }],
  },
  {
    id: "app-parameters",
    path: "/",
    importFile: { fixture: "secrets-everywhere" },
    waitFor: ".endpoint-option",
    then: [
      { click: ".endpoint-option", waitFor: ".overview" },
      { click: "[role=tab] >> nth=1", waitFor: ".params" },
    ],
  },
  {
    id: "app-headers",
    path: "/",
    importFile: { fixture: "secrets-everywhere" },
    waitFor: ".endpoint-option",
    then: [
      { click: ".endpoint-option", waitFor: ".overview" },
      { click: "[role=tab] >> nth=2", waitFor: ".headers" },
    ],
  },
  {
    id: "app-request",
    path: "/",
    importFile: { fixture: "secrets-everywhere" },
    waitFor: ".endpoint-option",
    then: [
      { click: ".endpoint-option >> nth=3", waitFor: ".overview" },
      { click: "[role=tab] >> nth=3", waitFor: ".message .code" },
    ],
  },
  {
    id: "app-response",
    path: "/",
    importFile: { fixture: "spec-examples" },
    waitFor: ".endpoint-option",
    then: [
      { click: ".endpoint-option", waitFor: ".overview" },
      { click: "[role=tab] >> nth=4", waitFor: ".message .code" },
    ],
  },
  {
    id: "app-schema",
    path: "/",
    importFile: { fixture: "mixed-types" },
    waitFor: ".endpoint-option",
    then: [
      { click: ".endpoint-option", waitFor: ".overview" },
      { click: "[role=tab] >> nth=5", waitFor: ".schema" },
    ],
  },
  {
    id: "app-evidence",
    path: "/",
    importFile: { fixture: "spec-examples" },
    waitFor: ".endpoint-option",
    then: [
      { click: ".endpoint-option", waitFor: ".overview" },
      { click: "[role=tab] >> nth=6", waitFor: ".strata-option" },
      { click: ".strata-option >> nth=1", waitFor: ".entry-view .code" },
    ],
  },
  {
    id: "app-export",
    path: "/",
    importFile: { fixture: "spec-examples" },
    waitFor: ".endpoint-option",
    then: [
      { click: ".titlebar-actions .btn-primary", waitFor: ".export-choices" },
      { click: ".export-group .check >> nth=0", waitFor: ".export-report" },
    ],
  },
  {
    id: "app-schema-none",
    path: "/",
    importFile: { fixture: "secrets-everywhere" },
    waitFor: ".endpoint-option",
    then: [
      { click: ".endpoint-option >> nth=3", waitFor: ".overview" },
      { click: "[role=tab] >> nth=5", waitFor: ".schema" },
    ],
  },
  {
    id: "app-key",
    path: "/",
    importFile: { fixture: "spec-examples" },
    waitFor: ".endpoint-option",
    then: [{ click: ".titlebar-actions button:has-text('Key')", waitFor: ".key-summary" }],
  },
  {
    id: "app-key-page",
    path: "/",
    importFile: { fixture: "spec-examples" },
    waitFor: ".endpoint-option",
    then: [
      { click: ".titlebar-actions button:has-text('Key')", waitFor: ".key-summary" },
      { click: ".key-summary button:has-text('Full reference')", waitFor: ".key-page" },
    ],
  },
  {
    id: "app-diagnostics",
    path: "/",
    importFile: { fixture: "malformed-entries" },
    waitFor: ".endpoint-option",
    then: [{ click: ".titlebar-diag", waitFor: ".diagnostics" }],
  },
  {
    id: "app-no-endpoints",
    path: "/",
    importFile: {
      name: "empty-session.har",
      text: '{"log":{"version":"1.2","creator":{"name":"shots","version":"1"},"entries":[]}}',
    },
    waitFor: ".no-endpoints",
  },
  {
    id: "app-unsupported",
    path: "/",
    importFile: {
      name: "live-session.har",
      text: '{"log":{"version":"1.2","creator":{"name":"shots","version":"1"},"entries":[{"startedDateTime":"2026-12-01T09:00:00.000Z","time":12,"request":{"method":"GET","url":"https://api.example.test/live","httpVersion":"HTTP/1.1","headers":[{"name":"Upgrade","value":"websocket"}],"queryString":[],"cookies":[],"headersSize":-1,"bodySize":0},"response":{"status":101,"statusText":"Switching Protocols","httpVersion":"HTTP/1.1","headers":[],"cookies":[],"content":{"size":0,"mimeType":""},"redirectURL":"","headersSize":-1,"bodySize":0},"cache":{},"timings":{"send":0,"wait":12,"receive":0}},{"startedDateTime":"2026-12-01T09:00:01.000Z","time":30,"request":{"method":"POST","url":"https://api.example.test/graphql","httpVersion":"HTTP/1.1","headers":[{"name":"Content-Type","value":"application/json"}],"queryString":[],"cookies":[],"postData":{"mimeType":"application/json","text":"{\\"query\\":\\"{ me { id } }\\"}"},"headersSize":-1,"bodySize":24},"response":{"status":200,"statusText":"OK","httpVersion":"HTTP/1.1","headers":[{"name":"Content-Type","value":"application/json"}],"cookies":[],"content":{"size":20,"mimeType":"application/json","text":"{\\"data\\":{\\"me\\":{\\"id\\":1}}}"},"redirectURL":"","headersSize":-1,"bodySize":20},"cache":{},"timings":{"send":0,"wait":30,"receive":0}},{"startedDateTime":"2026-12-01T09:00:02.000Z","time":20,"request":{"method":"GET","url":"https://api.example.test/users/1","httpVersion":"HTTP/1.1","headers":[],"queryString":[],"cookies":[],"headersSize":-1,"bodySize":0},"response":{"status":200,"statusText":"OK","httpVersion":"HTTP/1.1","headers":[{"name":"Content-Type","value":"application/json"}],"cookies":[],"content":{"size":8,"mimeType":"application/json","text":"{\\"id\\":1}"},"redirectURL":"","headersSize":-1,"bodySize":8},"cache":{},"timings":{"send":0,"wait":20,"receive":0}}]}}',
    },
    waitFor: ".app-page .banner",
  },
  {
    id: "app-not-a-har",
    path: "/",
    importFile: { name: "notes.json", text: "{}" },
    waitFor: ".import-failure",
  },
  {
    id: "app-not-json",
    path: "/",
    importFile: { name: "notes.har", text: "not json at all" },
    waitFor: ".import-failure",
  },
  {
    id: "app-truncated",
    path: "/",
    importFile: { name: "cut.har", text: '{"log": {"entries": [' },
    waitFor: ".import-failure",
  },
];

/** Close-ups at 4x device pixels: the marks and edges a 1x shot cannot show. */
export interface Detail {
  id: string;
  path: string;
  selector: string;
  /** Which match, when the selector matches several. */
  nth?: number;
}

export const DETAIL_SCALE = 4;
/** CSS pixels around a detail: the 2 px focus ring sits 2 px outside, corner marks 1 px. */
export const DETAIL_MARGIN = 8;

export const DETAILS: readonly Detail[] = [
  ...[0, 1, 2, 3].map((nth) => ({
    id: `grammar-row-${nth + 1}`,
    path: "/lab.html#grammar",
    selector: ".lab-row",
    nth,
  })),
  { id: "button-states", path: "/lab.html#controls", selector: ".lab-states", nth: 0 },
  { id: "title-bar", path: "/lab.html#shell", selector: ".titlebar" },
  { id: "key-strip", path: "/lab.html#shell", selector: ".shell-key" },
];

/** Output under design/shots/harness/ (git-ignored): `<theme>-<size>/<screen>.png` and
 *  `details/<theme>-<detail>.png`. */
export const screenFile = (theme: Theme, size: string, id: string) => `${theme}-${size}/${id}.png`;
export const detailFile = (theme: Theme, id: string) => `details/${theme}-${id}.png`;

/** The committed set in docs/screenshots/: small, reviewed in diffs, rewritten by every run. */
export const COMMITTED: readonly string[] = [
  // The final set after critique round 2 (C10.7): the Explorer in both themes, the Export
  // dialog, the open Key, the 1024 compact layout, and the line grammar at 4x.
  screenFile("light", "1280x800", "app-endpoint"),
  screenFile("dark", "1280x800", "app-endpoint"),
  screenFile("light", "1280x800", "app-export"),
  screenFile("dark", "1280x800", "app-key"),
  screenFile("light", "1024x640", "app-parameters"),
  detailFile("light", "grammar-row-1"),
];

/** Every file one run writes (screens and details), for the tests and the run summary. */
export function plannedFiles(): string[] {
  const files: string[] = [];
  for (const theme of THEMES) {
    for (const size of SIZES)
      for (const s of SCREENS) files.push(screenFile(theme, size.name, s.id));
    for (const d of DETAILS) files.push(detailFile(theme, d.id));
  }
  return files;
}
