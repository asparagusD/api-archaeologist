// `npm run e2e` (C8.6b): a smoke test of the browser build in Microsoft Edge. Import the
// spec-examples fixture, choose every origin, see its 8 endpoints in the export preview (the
// CLI finds the same 8), export, and receive one download per file with the app-chosen names.
// Exits non-zero, naming the step, on any failure, page error or request off the dev server.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { startHarness } from "../browser/harness.ts";

const FIXTURE = fileURLToPath(new URL("../../tests/fixtures/spec-examples.har", import.meta.url));
/** `npm run analyze -- tests/fixtures/spec-examples.har --summary` reports 8 endpoints. */
const ENDPOINTS = 8;
const TIMEOUT = 15_000;

async function main(): Promise<void> {
  const h = await startHarness();
  const errors: string[] = [];
  const step = (name: string) => process.stdout.write(`e2e: ${name}\n`);
  try {
    const context = await h.browser.newContext({ acceptDownloads: true });
    const page = await context.newPage();
    page.setDefaultTimeout(TIMEOUT);
    page.on("pageerror", (e) => errors.push(e.message));
    const offsite: string[] = [];
    page.on("request", (r) => {
      if (!r.url().startsWith(h.origin) && !r.url().startsWith("data:")) offsite.push(r.url());
    });

    step("open the browser build");
    await page.goto(`${h.origin}/`);
    await page.getByRole("heading", { level: 1, name: "API Archaeologist" }).waitFor();

    step("import spec-examples");
    await page.getByLabel("Open a HAR file").setInputFiles({
      name: "spec-examples.har",
      mimeType: "application/json",
      buffer: readFileSync(FIXTURE),
    });
    await page.getByRole("heading", { level: 1, name: "spec-examples.har" }).waitFor();
    await page.getByText("13 entries", { exact: true }).waitFor();

    step(`choose every origin and see ${ENDPOINTS} endpoints`);
    const exportRegion = page.getByRole("region", { name: "Export" });
    const origins = exportRegion.getByRole("group", { name: "Origins" }).getByRole("checkbox");
    const originCount = await origins.count();
    if (originCount === 0) throw new Error("export: no origins listed");
    for (let i = 0; i < originCount; i++) await origins.nth(i).check();
    await page.getByText(`${ENDPOINTS} endpoints written.`).waitFor();

    step("export OpenAPI JSON (one file per origin, inside the 10-downloads-per-click limit)");
    const formats = exportRegion.getByRole("group", { name: "Formats" });
    await formats.getByRole("checkbox", { name: "OpenAPI YAML" }).uncheck();
    await formats.getByRole("checkbox", { name: "Markdown" }).uncheck();
    const exportButton = exportRegion.getByRole("button", {
      name: "Export",
      exact: true,
    });
    const downloads: string[] = [];
    page.on("download", (d) => downloads.push(d.suggestedFilename()));
    await exportButton.click();
    const result = page.getByRole("region", { name: "Export result" });
    await result.waitFor();
    const lines = await result.getByRole("listitem").allTextContents();
    if (lines.length !== originCount) {
      throw new Error(`export: ${lines.length} result lines for ${originCount} origins`);
    }
    // ExportScreen's OUTCOME_TEXT for the browser adapter's "downloaded".
    for (const l of lines) {
      if (!l.endsWith(": handed to the browser as a download")) throw new Error(`export: ${l}`);
    }
    await page.waitForTimeout(500);
    if (downloads.length !== lines.length) {
      throw new Error(`export: ${lines.length} files reported, ${downloads.length} downloads`);
    }
    if (offsite.length > 0) throw new Error(`requests left the dev server: ${offsite.join(", ")}`);
    if (errors.length > 0) throw new Error(`page errors: ${errors.join("; ")}`);
    step(`passed (${downloads.length} downloads: ${downloads.join(", ")})`);
    await context.close();
  } finally {
    await h.close();
  }
}

main().catch((e: unknown) => {
  process.stderr.write(`e2e: FAILED: ${(e as Error).message}\n`);
  process.exitCode = 1;
});
