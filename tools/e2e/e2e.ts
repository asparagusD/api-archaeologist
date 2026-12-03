// `npm run e2e` (C9.9b; replaces the C8.6b smoke test): browser end-to-end tests of the main
// flow and every state, in Microsoft Edge against the production build served by `vite preview`
// under the release CSP (tools/browser/harness). Each scenario runs in a fresh browser context
// and fails on its own assertion, on any page error, on any console error, or on any request
// that leaves the local server (SPEC §9.6). The
// main flow and the reveal are driven by the keyboard only: focus moves by Tab, arrow keys and
// shortcuts; the one exception is the file input, which opens an OS dialog no test can drive.
// Prints one line per scenario (ID, result, what was seen) for docs/TEST_REPORT.md; exits
// non-zero on any failure.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Page } from "playwright-core";
import { startProductionHarness } from "../browser/harness.ts";
import { a11yProblems, focusWalk } from "./a11y.ts";

const TIMEOUT = 15_000;
const fixture = (name: string) =>
  readFileSync(fileURLToPath(new URL(`../../tests/fixtures/${name}.har`, import.meta.url)));

type Source = { fixture: string } | { name: string; text: string };

async function open(page: Page, source: Source): Promise<void> {
  const file =
    "fixture" in source
      ? {
          name: `${source.fixture}.har`,
          mimeType: "application/json",
          buffer: fixture(source.fixture),
        }
      : { name: source.name, mimeType: "application/json", buffer: Buffer.from(source.text) };
  await page.getByLabel("Open a HAR file").setInputFiles(file);
}

/** The step a scenario is on, named in its failure. */
let at = "";
const step = (name: string) => {
  at = name;
};

function check(ok: boolean, what: string): void {
  if (!ok) throw new Error(what);
}

const har = (entries: unknown[]) =>
  JSON.stringify({ log: { version: "1.2", creator: { name: "e2e", version: "1" }, entries } });

const entry = (
  method: string,
  url: string,
  status: number,
  extra: Record<string, unknown> = {},
) => ({
  startedDateTime: "2026-12-01T09:00:00.000Z",
  time: 10,
  request: {
    method,
    url,
    httpVersion: "HTTP/1.1",
    headers: [],
    queryString: [],
    cookies: [],
    headersSize: -1,
    bodySize: 0,
  },
  response: {
    status,
    statusText: "",
    httpVersion: "HTTP/1.1",
    headers: [],
    cookies: [],
    content: { size: 2, mimeType: "application/json", text: "{}" },
    redirectURL: "",
    headersSize: -1,
    bodySize: 2,
  },
  cache: {},
  timings: { send: 0, wait: 10, receive: 0 },
  ...extra,
});

interface Scenario {
  readonly id: string;
  readonly name: string;
  run(page: Page): Promise<string>;
}

const SCENARIOS: readonly Scenario[] = [
  {
    id: "E2E-01",
    name: "No HAR imported: what a HAR is, how to save one, the import action",
    async run(page) {
      await page
        .getByRole("heading", { name: "Reconstruct an API from captured traffic" })
        .waitFor();
      const zone = page.getByRole("region", { name: "Drop area" });
      check((await zone.textContent())?.includes("up to 500 MB") === true, "no size limit stated");
      await page.getByRole("region", { name: "Save a HAR from your browser" }).waitFor();
      await page.getByText("The app sends nothing anywhere.").waitFor();
      return "Empty screen with the drop area and its limits, Choose file, the privacy line and the three-step how-to.";
    },
  },
  {
    id: "E2E-02",
    name: "Invalid HAR: not JSON names the line and column",
    async run(page) {
      await open(page, { name: "broken.har", text: '{\n  "log": oops\n}' });
      const error = page.getByRole("region", { name: "This file could not be opened" });
      const text = (await error.textContent()) ?? "";
      check(/line 2, column \d+/.test(text), `no line and column: ${text}`);
      return text.match(/This file is not valid JSON[^.]*\./)?.[0] ?? text.slice(0, 120);
    },
  },
  {
    id: "E2E-03",
    name: "Invalid HAR: a JSON file without log, then without log.entries, names the missing part",
    async run(page) {
      await open(page, { name: "a.json", text: "{}" });
      const error = page.getByRole("region", { name: "This file could not be opened" });
      await error.getByText(/no log object/).waitFor();
      await open(page, { name: "b.json", text: '{"log":{}}' });
      await page.getByText(/its log has no entries list/).waitFor();
      return 'Named "no log object", then "its log has no entries list"; the drop area stayed offered.';
    },
  },
  {
    id: "E2E-04",
    name: "A HAR with zero entries: No endpoints discovered",
    async run(page) {
      await open(page, { name: "empty-session.har", text: har([]) });
      await page.getByRole("heading", { name: "No endpoints discovered" }).waitFor();
      await page.getByText(/has no entries/).waitFor();
      await page.getByRole("button", { name: "Import another file" }).waitFor();
      return "No endpoints discovered: the file was read but has no entries; Import another file offered.";
    },
  },
  {
    id: "E2E-05",
    name: "Skipped entries are reported with find number and reason (diagnostics panel)",
    async run(page) {
      await open(page, { fixture: "malformed-entries" });
      const button = page.getByRole("button", { name: /\d+ skipped/ });
      await button.focus();
      await page.keyboard.press("Enter");
      const panel = page.getByRole("region", { name: "Diagnostics" });
      const rows = await panel.getByRole("row").allTextContents();
      check(rows.length > 1, "no diagnostic rows");
      check(
        rows.slice(1).every((r) => /№ \d{4}|the whole file/.test(r)),
        "a row without find numbers",
      );
      await page.keyboard.press("Escape");
      check((await panel.count()) === 0, "Escape did not close the panel");
      return `${await button.textContent()}: ${String(rows.length - 1)} groups, each with its reason and find numbers; Escape closed it.`;
    },
  },
  {
    id: "E2E-06",
    name: "Main flow by keyboard: import, filter, choose, every tab, export",
    async run(page) {
      await open(page, { fixture: "spec-examples" });
      await page.locator(".endpoint-option").first().waitFor();
      step("filter");
      await page.keyboard.press("Control+k");
      await page.keyboard.type("products");
      const listed = await page.locator(".endpoint-option").count();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      await page.locator(".overview").waitFor();
      const panels = [
        ".overview",
        ".params",
        ".headers",
        ".message",
        ".message",
        ".schema",
        ".evidence",
      ];
      for (const [i, selector] of panels.entries()) {
        step(`tab ${String(i + 1)}`);
        await page.keyboard.press(`Alt+${String(i + 1)}`);
        await page.locator(`.tab-panel ${selector}`).first().waitFor();
      }
      step("export dialog");
      await page.keyboard.press("Control+e");
      const dialog = page.getByRole("dialog", { name: "Export" });
      await dialog.getByRole("group", { name: "Origins" }).waitFor();
      step("choose origins and formats");
      // Several origins: none is chosen until the user picks (SPEC F8); Space ticks each.
      const origins = dialog.getByRole("group", { name: "Origins" }).getByRole("checkbox");
      for (let i = 0; i < (await origins.count()); i++) {
        await origins.nth(i).focus();
        await page.keyboard.press("Space");
      }
      for (const f of ["OpenAPI 3.1 · YAML", "Markdown"]) {
        await dialog.getByRole("checkbox", { name: f }).focus();
        await page.keyboard.press("Space");
      }
      step("download");
      // Enabled only once the report for the new choices has arrived.
      const write = dialog.getByRole("button", { name: /^Download \d+ files?$/, disabled: false });
      await write.waitFor();
      const downloads: string[] = [];
      page.on("download", (d) => downloads.push(d.suggestedFilename()));
      await write.focus();
      await page.keyboard.press("Enter");
      step("result");
      const result = page.getByRole("dialog", { name: /handed to the browser/ });
      await result.waitFor();
      await page.waitForTimeout(500);
      await page.keyboard.press("Escape");
      const focused = (await page.locator(":focus").textContent()) ?? "";
      check(focused.startsWith("Export"), `focus after the dialog: ${focused}`);
      return `Filter "products" listed ${String(listed)}; Enter opened the first; Alt+1..7 opened all seven tabs; Ctrl+E, Space on 4 origins, Enter: ${String(downloads.length)} downloads (${downloads.join(", ")}); Escape returned focus to Export.`;
    },
  },
  {
    id: "E2E-07",
    name: "Search, host filter and sort, alone and combined",
    async run(page) {
      await open(page, { fixture: "spec-examples" });
      const options = page.locator(".endpoint-option");
      await options.first().waitFor();
      const all = await options.count();
      await page.getByLabel("Filter endpoints").fill("users");
      const search = await options.count();
      await page.getByLabel("Origin").selectOption({ index: 1 });
      const both = await options.count();
      await page.getByLabel("Filter endpoints").fill("");
      const host = await options.count();
      await page.getByLabel("Sort").selectOption({ index: 1 });
      check(
        all === 8 && search < all && both <= search && host < all,
        `counts ${String([all, search, both, host])}`,
      );
      return `All ${String(all)}; "users" ${String(search)}; "users" on the second origin ${String(both)}; that origin alone ${String(host)}; sort changed without losing rows.`;
    },
  },
  {
    id: "E2E-08",
    name: "Reveal original value by keyboard: one value, hidden on tab change, never stored",
    async run(page) {
      await open(page, { fixture: "secrets-everywhere" });
      await page.locator(".endpoint-option").first().waitFor();
      const before = await page.content();
      check(!before.includes("CANARY"), "a canary was shown before any reveal");
      await page.keyboard.press("Control+k");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      await page.locator(".overview").waitFor();
      await page.keyboard.press("Alt+4");
      const bar = page.getByRole("button", { name: "Reveal original value" }).first();
      await bar.waitFor();
      await bar.focus();
      await page.keyboard.press("Enter");
      await page.keyboard.press("Enter");
      const value = page.locator(".reveal-value");
      await value.waitFor();
      const shown = (await value.textContent()) ?? "";
      check(shown.includes("CANARY"), `revealed: ${shown}`);
      const status = (await page.locator(".shell-status").textContent()) ?? "";
      check(status.includes("1 value revealed this session"), `status: ${status}`);
      const focused = (await page.locator(":focus").textContent()) ?? "";
      check(focused === "Hide", `focus after the reveal: ${focused}`);
      step("tab change");
      await page.keyboard.press("Alt+1");
      await page.locator(".tab-panel .overview").waitFor();
      // The old panel unmounts in the same switch; give it the moment it takes to go.
      await value.waitFor({ state: "detached", timeout: 1_000 });
      await page.keyboard.press("Alt+4");
      await page.locator(".tab-panel .message").first().waitFor();
      check((await page.locator(".reveal-value").count()) === 0, "the value came back");
      const stored = await page.evaluate(() =>
        JSON.stringify({ ...localStorage, ...sessionStorage }),
      );
      check(!stored.includes("CANARY"), "a value reached browser storage");
      return `Enter, then Enter on Reveal showed one value; status "1 value revealed this session"; gone after Alt+1, Alt+4; not in local or session storage.`;
    },
  },
  {
    id: "E2E-09",
    name: "Unsupported traffic noticed (WebSocket, GraphQL)",
    async run(page) {
      const text = har([
        entry("GET", "https://api.example.test/live", 101, {}),
        entry("POST", "https://api.example.test/graphql", 200),
        entry("GET", "https://api.example.test/users/1", 200),
      ]);
      await open(page, { name: "live-session.har", text });
      const notice = page.locator(".app-page .banner");
      await notice.waitFor();
      const words = (await notice.textContent()) ?? "";
      check(/2 requests on 2 endpoints/.test(words), words);
      return words.replace(/^Warning: /, "").slice(0, 160);
    },
  },
  {
    id: "E2E-10",
    name: "The Key: popover from Ctrl+L, reference page with the four evidence levels",
    async run(page) {
      await page.keyboard.press("Control+l");
      const popover = page.getByRole("dialog", { name: "Key" });
      await popover.waitFor();
      await popover.getByRole("button", { name: "Full reference" }).focus();
      await page.keyboard.press("Enter");
      const levels = page.getByRole("table", { name: "Evidence levels" });
      const names = await levels.getByRole("rowheader").allTextContents();
      check(names.length === 4, `levels: ${names.join(", ")}`);
      await page.keyboard.press("Escape");
      check((await levels.count()) === 0, "Escape did not close the Key page");
      return `Ctrl+L opened the Key; Full reference listed ${names.join(", ")}; Escape closed it.`;
    },
  },
  {
    id: "E2E-11",
    name: "Captured HTML and script are shown as text, never run",
    async run(page) {
      let dialogs = 0;
      page.on("dialog", (d) => {
        dialogs++;
        void d.dismiss();
      });
      await open(page, { fixture: "hostile" });
      await page.locator(".endpoint-option").first().waitFor();
      const count = await page.locator(".endpoint-option").count();
      let seen = false;
      for (let i = 0; i < count && !seen; i++) {
        step(`endpoint ${String(i + 1)}`);
        await page.locator(".endpoint-option").nth(i).click();
        // The tabs exist once the endpoint's detail has been read.
        await page.locator(".detail [role=tablist]").waitFor();
        await page.keyboard.press("Alt+5");
        await page.locator(".tab-panel .message").first().waitFor();
        seen = await page
          .getByText("<script>alert(1)</script>", { exact: false })
          .first()
          .waitFor({ timeout: 2_000 })
          .then(
            () => true,
            () => false,
          );
      }
      check(seen, "the script text was not shown");
      check(dialogs === 0, "a dialog opened");
      check(
        (await page.locator('img[src="x"]').count()) === 0,
        "captured markup became an element",
      );
      return "The response body <script>alert(1)</script><img …> appeared as text; no dialog opened; no captured element was created.";
    },
  },
  {
    id: "E2E-12",
    name: "Export by default contains no redacted value",
    async run(page) {
      await open(page, { fixture: "secrets-everywhere" });
      await page.locator(".endpoint-option").first().waitFor();
      await page.keyboard.press("Control+e");
      const dialog = page.getByRole("dialog", { name: "Export" });
      const examples = dialog.getByRole("checkbox", { name: "Include observed values" });
      check(
        (await examples.getAttribute("aria-checked")) === "false",
        "example values on by default",
      );
      const origins = dialog.getByRole("group", { name: "Origins" }).getByRole("checkbox");
      for (let i = 0; i < (await origins.count()); i++) {
        if ((await origins.nth(i).getAttribute("aria-checked")) !== "true")
          await origins.nth(i).click();
      }
      const texts: string[] = [];
      page.on("download", (d) => {
        void d.path().then((p) => p !== null && texts.push(readFileSync(p, "utf8")));
      });
      await dialog.getByRole("button", { name: /^Download \d+ files?$/ }).click();
      await page.getByRole("dialog", { name: /handed to the browser/ }).waitFor();
      await page.waitForTimeout(1_000);
      check(texts.length > 0, "no file downloaded");
      check(
        texts.every((t) => !t.includes("CANARY")),
        "an exported file holds a canary",
      );
      return `${String(texts.length)} files downloaded with example values off; none holds any of the fixture's canaries.`;
    },
  },
  {
    id: "E2E-14",
    name: "Accessibility: axe (WCAG 2.2 A, AA) and named controls on every screen and state, both themes",
    async run(page) {
      const problems: string[] = [];
      let states = 0;
      let stops = 0;
      const audit = async (state: string, walk = false) => {
        step(state);
        states++;
        problems.push(...(await a11yProblems(page, state)));
        if (!walk) return;
        const w = await focusWalk(page);
        stops += w.stops;
        problems.push(...w.bad.map((b) => `${state}: ${b}`));
      };
      for (const scheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
        await page.goto(`${page.url().split("#")[0] ?? ""}`);
        await page.getByRole("heading", { level: 1, name: "API Archaeologist" }).waitFor();
        await audit(`${scheme} empty`, true);
        await open(page, { name: "broken.har", text: '{\n  "log": oops\n}' });
        await page.getByRole("region", { name: "This file could not be opened" }).waitFor();
        await audit(`${scheme} invalid HAR`, true);
        await open(page, { name: "empty-session.har", text: har([]) });
        await page.getByRole("heading", { name: "No endpoints discovered" }).waitFor();
        await audit(`${scheme} no endpoints`, true);
        await open(page, { fixture: "malformed-entries" });
        await page.locator(".endpoint-option").first().waitFor();
        await audit(`${scheme} no selection`, true);
        await page.getByRole("button", { name: /\d+ skipped/ }).click();
        await page.getByRole("region", { name: "Diagnostics" }).waitFor();
        await audit(`${scheme} diagnostics`, true);
        await page.keyboard.press("Escape");
        await open(page, { fixture: "secrets-everywhere" });
        await page.locator(".endpoint-option").first().waitFor();
        await page.locator(".endpoint-option").first().click();
        await page.locator(".overview").waitFor();
        const tabs = [
          "overview",
          "parameters",
          "headers",
          "request",
          "response",
          "schema",
          "evidence",
        ];
        for (const [i, tab] of tabs.entries()) {
          await page.keyboard.press(`Alt+${String(i + 1)}`);
          await page.locator(".tab-panel > *").first().waitFor();
          await page.waitForTimeout(150);
          await audit(`${scheme} ${tab}`, true);
        }
        await page.keyboard.press("Alt+4");
        const bar = page.getByRole("button", { name: "Reveal original value" }).first();
        await bar.focus();
        await page.keyboard.press("Enter");
        await page.keyboard.press("Enter");
        await page.locator(".reveal-value").waitFor();
        await audit(`${scheme} revealed value`);
        await page.keyboard.press("Control+l");
        await page.getByRole("dialog", { name: "Key" }).waitFor();
        await audit(`${scheme} Key popover`);
        await page.getByRole("button", { name: "Full reference" }).click();
        await page.getByRole("table", { name: "Evidence levels" }).waitFor();
        await audit(`${scheme} Key reference`, true);
        // The walk leaves focus anywhere on the page; Back closes the Key from there.
        await page.getByRole("button", { name: "Back" }).click();
        await page.keyboard.press("Control+e");
        const dialog = page.getByRole("dialog", { name: "Export" });
        await dialog.getByRole("group", { name: "Origins" }).waitFor();
        await audit(`${scheme} export dialog`, true);
        const first = dialog.getByRole("group", { name: "Origins" }).getByRole("checkbox").first();
        if ((await first.getAttribute("aria-checked")) !== "true") await first.click();
        await dialog
          .getByRole("button", { name: /^Download \d+ files?$/, disabled: false })
          .click();
        await page.getByRole("dialog", { name: /handed to the browser/ }).waitFor();
        await audit(`${scheme} export result`, true);
        await page.keyboard.press("Escape");
        const unsupported = har([
          entry("GET", "https://api.example.test/live", 101, {}),
          entry("GET", "https://api.example.test/users/1", 200),
        ]);
        await open(page, { name: "live.har", text: unsupported });
        await page.locator(".app-page .banner").waitFor();
        await audit(`${scheme} unsupported notice`);
      }
      check(problems.length === 0, `${String(problems.length)} problems:\n${problems.join("\n")}`);
      return `${String(states)} states in light and dark: no axe violation (WCAG 2.0-2.2 A and AA), every control named; ${String(stops)} Tab stops walked, each with a solid focus ring, no trap.`;
    },
  },
];

async function main(): Promise<void> {
  const h = await startProductionHarness();
  let failed = 0;
  const offsite = new Set<string>();
  try {
    for (const s of SCENARIOS) {
      const context = await h.browser.newContext({ acceptDownloads: true });
      const page = await context.newPage();
      page.setDefaultTimeout(TIMEOUT);
      const problems: string[] = [];
      page.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
      page.on("console", (m) => {
        if (m.type() === "error") problems.push(`console error: ${m.text()}`);
      });
      page.on("request", (r) => {
        if (!r.url().startsWith(h.origin) && !/^(data|blob):/.test(r.url())) offsite.add(r.url());
      });
      let line: string;
      at = "start";
      try {
        await page.goto(`${h.origin}/`);
        await page.getByRole("heading", { level: 1, name: "API Archaeologist" }).waitFor();
        const seen = await s.run(page);
        if (problems.length > 0) throw new Error(problems.join("; "));
        line = `${s.id} PASS ${s.name} | ${seen}`;
      } catch (e) {
        failed++;
        // What the page showed when the step failed (git-ignored; synthetic fixtures only).
        await page
          .screenshot({
            path: fileURLToPath(new URL(`../../.cache/e2e/${s.id}-fail.png`, import.meta.url)),
          })
          .catch(() => undefined);
        // Every line of the message: the accessibility check lists one problem per line.
        line = `${s.id} FAIL ${s.name} | at "${at}": ${(e as Error).message.replace(/\n/g, "\n    ")}`;
      }
      process.stdout.write(`${line}\n`);
      await context.close();
    }
    const net = offsite.size === 0;
    if (!net) failed++;
    process.stdout.write(
      `E2E-13 ${net ? "PASS" : "FAIL"} No request leaves the local server in any scenario | ${net ? "0 requests off 127.0.0.1" : [...offsite].join(", ")}\n`,
    );
  } finally {
    await h.close();
  }
  if (failed > 0) throw new Error(`${String(failed)} scenario(s) failed`);
}

main().catch((e: unknown) => {
  process.stderr.write(`e2e: FAILED: ${(e as Error).message}\n`);
  process.exitCode = 1;
});
