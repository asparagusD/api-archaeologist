// `npm run bench` (C11.2): import and interaction benchmarks, and the SPEC §9.6 reliability
// checks, in Edge against the production build under the release CSP (tools/browser/harness).
// Times are taken in the page by observers installed before it loads, never by the app: phase
// rows changing state, the status line reading "Opened", long tasks, Event Timing. Prints one
// JSON line per measurement (numbers and the app's own status text, never capture content).
// Usage: npm run bench [-- --runs 3] [-- --only import|ui|reliability] [-- --sizes 1,10,50,150]
// (`--sizes` takes the large-synthetic sizes in MB to import; its file must exist, see
// `npm run fixtures:large`).
import { statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { BrowserContext, Page } from "playwright-core";
import { startProductionHarness, type Harness } from "../browser/harness.ts";
import { benchFixtures } from "./benchFixtures.ts";

const argv = process.argv.slice(2);
const flag = (name: string) => {
  const i = argv.indexOf(name);
  return i < 0 ? undefined : argv[i + 1];
};
const RUNS = Number(flag("--runs") ?? "3");
const ONLY = flag("--only");
const SIZES = (flag("--sizes") ?? "1,10,50,150").split(",").map(Number);
const large = (mb: number) =>
  fileURLToPath(
    new URL(`../../.cache/fixtures/large-synthetic-${String(mb)}mb-s1.har`, import.meta.url),
  );
const fixture = (name: string) =>
  fileURLToPath(new URL(`../../tests/fixtures/${name}.har`, import.meta.url));

/** Installed before any app script: records when the file is chosen, when each phase row
 *  changes state, when the status says "Opened" or the failure appears, and long tasks. */
const PROBE = `(() => {
  const b = { t0: null, phases: {}, opened: null, failed: null, long: [] };
  window.__bench = b;
  document.addEventListener("change", (e) => {
    if (e.target && e.target.type === "file") { b.t0 = performance.now(); b.phases = {}; b.opened = null; b.failed = null; }
  }, true);
  new PerformanceObserver((l) => { for (const e of l.getEntries()) b.long.push([e.startTime, e.duration]); })
    .observe({ type: "longtask", buffered: true });
  new MutationObserver(() => {
    const now = performance.now();
    document.querySelectorAll(".phases > .phase").forEach((r, i) => {
      const k = i + ":" + r.getAttribute("data-state");
      if (!(k in b.phases)) b.phases[k] = now;
    });
    const status = document.querySelector(".shell-status");
    if (b.opened === null && status && status.textContent.startsWith("Opened")) b.opened = now;
    if (b.failed === null && document.querySelector(".import-failure")) b.failed = now;
  }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
})()`;

interface Probe {
  t0: number | null;
  phases: Record<string, number>;
  opened: number | null;
  failed: number | null;
  long: [number, number][];
}

const out = (o: object) => process.stdout.write(`${JSON.stringify(o)}\n`);
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? NaN;
const ms = (a: number | undefined | null, b: number | undefined | null) =>
  a == null || b == null ? null : Math.round(b - a);

async function freshPage(h: Harness): Promise<{ context: BrowserContext; page: Page }> {
  const context = await h.browser.newContext({
    viewport: { width: 1280, height: 800 },
    reducedMotion: "no-preference",
    acceptDownloads: true,
  });
  await context.addInitScript(PROBE);
  const page = await context.newPage();
  page.setDefaultTimeout(300_000);
  await page.goto(`${h.origin}/`);
  await page.getByRole("heading", { level: 1, name: "API Archaeologist" }).waitFor();
  return { context, page };
}

/** Sets the file and waits for "Opened" or the failure; returns the probe's record. */
async function importFile(page: Page, path: string): Promise<Probe> {
  await page.getByLabel("Open a HAR file").setInputFiles(path);
  // Polled with evaluate: waitForFunction runs its predicate through eval, which the release
  // CSP (script-src 'self', no 'unsafe-eval') refuses.
  const deadline = Date.now() + 300_000;
  while (!(await page.evaluate<boolean>("__bench.opened !== null || __bench.failed !== null"))) {
    if (Date.now() > deadline) throw new Error("import did not finish within 300 s");
    await page.waitForTimeout(50);
  }
  await page.waitForTimeout(800); // the results commit and the excavation finish
  return page.evaluate<Probe>("__bench");
}

function importTimes(p: Probe) {
  const done = (i: number) => p.phases[`${String(i)}:done`];
  const end = p.opened ?? p.failed;
  const during = p.long.filter(
    ([s]) => p.t0 !== null && end !== null && s >= p.t0 && s <= end + 800,
  );
  return {
    read: ms(p.t0, done(0)),
    parse: ms(done(0), done(1)),
    normalize: ms(done(1), done(2)),
    analyse: ms(done(2), p.opened), // grouping and the first list
    total: ms(p.t0, end),
    longTasks: during.length,
    longestTask: during.length === 0 ? 0 : Math.round(Math.max(...during.map(([, d]) => d))),
  };
}

type ImportTimes = ReturnType<typeof importTimes>;

async function importBench(h: Harness) {
  for (const mb of SIZES) {
    const runs: ImportTimes[] = [];
    for (let r = 0; r < RUNS; r++) {
      const { context, page } = await freshPage(h);
      runs.push(importTimes(await importFile(page, large(mb))));
      await context.close();
    }
    const keys = Object.keys(runs[0] ?? {}) as (keyof ImportTimes)[];
    const pick = (k: keyof ImportTimes) =>
      median(runs.map((x) => x[k]).filter((v): v is number => v !== null));
    out({
      bench: "import",
      fileMB: Math.round(statSync(large(mb)).size / 1e5) / 10,
      runs: RUNS,
      median: Object.fromEntries(keys.map((k) => [k, pick(k)])),
      totals: runs.map((x) => x.total),
    });
  }
}

/** Keystroke to next paint (Event Timing), the longest per interaction, while typing `text`. */
async function typingLatency(page: Page, text: string): Promise<number[]> {
  await page.evaluate(`window.__events = []; new PerformanceObserver((l) => { for (const e of l.getEntries())
    if (e.interactionId) __events.push([e.interactionId, e.duration]); })
    .observe({ type: "event", durationThreshold: 16, buffered: false }); true`);
  await page.keyboard.press("Control+k");
  for (const ch of text) {
    await page.keyboard.type(ch);
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(400);
  const events = await page.evaluate<[number, number][]>("__events");
  const per = new Map<number, number>();
  for (const [id, d] of events) per.set(id, Math.max(per.get(id) ?? 0, d));
  return [...per.values()];
}

/** In the page: does `action`, then times until `done` (a JS condition) holds and a frame has
 *  painted. */
const timeUntil = (action: string, done: string) => `new Promise((resolve) => {
  const t = performance.now();
  ${action};
  const check = () => (${done})
    ? requestAnimationFrame(() => resolve(Math.round(performance.now() - t)))
    : requestAnimationFrame(check);
  check();
})`;
const exists = (selector: string) => `document.querySelector(${JSON.stringify(selector)}) !== null`;

async function uiBench(h: Harness) {
  const f = benchFixtures();
  for (const [name, path] of [
    ["2,000 endpoints", f.endpoints2000],
    ["5,000 endpoints", f.endpoints5000],
  ] as const) {
    const { context, page } = await freshPage(h);
    const imported = importTimes(await importFile(page, path));
    const keys = await typingLatency(page, "api bc list");
    // Usable list: End reaches the last row; scrolling the whole list drops no long frame.
    await page.keyboard.press("Escape");
    await page.locator(".endpoint-list").focus();
    await page.keyboard.press("End");
    const last = await page.evaluate<string | null>(
      `document.querySelector(".endpoint-option[data-active]")?.getAttribute("aria-posinset") ?? null`,
    );
    const before = (await page.evaluate<Probe>("__bench")).long.length;
    await page.locator(".endpoint-list").hover();
    for (let i = 0; i < 60; i++) await page.mouse.wheel(0, -1_000);
    const scrollLong = (await page.evaluate<Probe>("__bench")).long.length - before;
    out({
      bench: "list",
      name,
      importTotal: imported.total,
      keystrokeMs: keys,
      worst: Math.max(...keys),
      lastRow: last,
      longTasksWhileScrolling: scrollLong,
    });
    await context.close();
  }
  {
    const { context, page } = await freshPage(h);
    await importFile(page, f.samples500);
    const open = await page.evaluate<number>(
      timeUntil(
        `document.querySelector(".endpoint-option").click()`,
        exists(".tab-panel .overview"),
      ),
    );
    await page.waitForTimeout(1_000);
    const schema = await page.evaluate<number>(
      timeUntil(
        `document.querySelector('[role="tab"]:nth-child(6)').click()`,
        exists(".tab-panel .schema-tree"),
      ),
    );
    const evidence = await page.evaluate<number>(
      timeUntil(
        `document.querySelector('[role="tab"]:nth-child(7)').click()`,
        exists(".tab-panel .strata-option"),
      ),
    );
    out({
      bench: "detail",
      name: "1 endpoint, 500 samples",
      openMs: open,
      schemaTabMs: schema,
      evidenceTabMs: evidence,
    });
    await context.close();
  }
  {
    const { context, page } = await freshPage(h);
    await importFile(page, f.export500);
    await page.keyboard.press("Control+e");
    const dialog = page.getByRole("dialog", { name: "Export" });
    const origins = dialog.getByRole("group", { name: "Origins" }).getByRole("checkbox");
    const n = await origins.count();
    for (let i = 0; i < n - 1; i++) await origins.nth(i).click();
    await page.waitForTimeout(1_000);
    // The worker builds every file's bytes when the choices change (Download waits for them):
    // build = the last origin ticked until "Download 15 files" is enabled; save = Download until
    // the result lists the files.
    const download = `[...document.querySelectorAll('[role="dialog"] button')].find((b) => /^Download \\d+ files$/.test(b.textContent))`;
    const buildMs = await page.evaluate<number>(
      timeUntil(
        `document.querySelectorAll('[role="dialog"] [role="checkbox"]')[${String(n - 1)}].click()`,
        `(${download})?.textContent === "Download 15 files" && !(${download}).disabled`,
      ),
    );
    const saveMs = await page.evaluate<number>(
      timeUntil(`(${download}).click()`, exists('[role="dialog"] .export-files')),
    );
    out({
      bench: "export",
      name: "500 endpoints, 5 origins, JSON + YAML + Markdown (15 files)",
      buildMs,
      saveMs,
      totalMs: buildMs + saveMs,
    });
    await context.close();
  }
}

async function reliability(h: Harness) {
  const f = benchFixtures();
  {
    const { context, page } = await freshPage(h);
    const p = await importFile(page, large(500.1));
    const text = (await page.locator(".import-failure").textContent()) ?? "";
    out({
      check: "refusal above 500 MB",
      ms: ms(p.t0, p.failed),
      namesLimit: /500 MB/.test(text),
      message: text.slice(0, 160),
    });
    await context.close();
  }
  {
    const { context, page } = await freshPage(h);
    await importFile(page, f.malformed);
    out({
      check: "one malformed entry among 3,000",
      status: await page.locator(".shell-status").textContent(),
    });
    await context.close();
  }
  {
    const { context, page } = await freshPage(h);
    await importFile(page, fixture("secrets-everywhere"));
    const rowsBefore = await page.locator(".endpoint-option").count();
    const workersBefore = page.workers().length;
    await page.evaluate("__bench.opened = null");
    await importFile(page, fixture("minimal"));
    const html = await page.content();
    out({
      check: "second import shares nothing",
      first: { rows: rowsBefore, workers: workersBefore },
      workers: page.workers().length,
      canaryInPage: html.includes("CANARY"),
      status: await page.locator(".shell-status").textContent(),
      rows: await page.locator(".endpoint-option").count(),
    });
    await context.close();
  }
}

const h = await startProductionHarness();
try {
  if (ONLY === undefined || ONLY === "reliability") await reliability(h);
  if (ONLY === undefined || ONLY === "ui") await uiBench(h);
  if (ONLY === undefined || ONLY === "import") await importBench(h);
} finally {
  await h.close();
}
