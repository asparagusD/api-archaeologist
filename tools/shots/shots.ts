// `npm run shots` (C8.6b): captures every screen in tools/shots/manifest.ts in both themes at
// 1280x800 and 1024x640, the details at 4x, into design/shots/harness/ (git-ignored), then copies
// the committed set into docs/screenshots/. The theme is the OS colour scheme (the app's
// "system" preference), emulated per browser context; motion is reduced so no shot lands
// mid-animation. Look at the shots after every UI change (design-review).
import { copyFileSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Page } from "playwright-core";
import { startHarness } from "../browser/harness.ts";
import {
  COMMITTED,
  DETAIL_MARGIN,
  DETAIL_SCALE,
  DETAILS,
  detailFile,
  plannedFiles,
  SCREENS,
  screenFile,
  SIZES,
  THEMES,
  type ImportFile,
} from "./manifest.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));
const OUT = join(root, "design/shots/harness");
const COMMITTED_DIR = join(root, "docs/screenshots");

/** Synthetic input only (CLAUDE.md MCP safety): a committed fixture or a few bytes of text. */
function filePayload(f: ImportFile) {
  if ("fixture" in f) {
    const name = `${f.fixture}.har`;
    return {
      name,
      mimeType: "application/json",
      buffer: readFileSync(join(root, "tests/fixtures", name)),
    };
  }
  return { name: f.name, mimeType: "application/json", buffer: Buffer.from(f.text) };
}

async function settle(page: Page): Promise<void> {
  // A string, because tools are type-checked without the DOM library.
  await page.evaluate("document.fonts.ready.then(() => true)");
  // The excavation finish (C10.2) ends on its own timer; shots show the resting screen.
  await page.locator(".excavation-cover").waitFor({ state: "detached" });
  // And every running animation (the reconstruction's reduced fade, C10.3) has ended.
  await page.evaluate(
    "Promise.all(document.getAnimations().map((a) => a.finished.catch(() => null))).then(() => true)",
  );
}

async function main(): Promise<void> {
  rmSync(OUT, { recursive: true, force: true });
  const h = await startHarness();
  const errors: string[] = [];
  try {
    for (const theme of THEMES) {
      for (const size of SIZES) {
        const context = await h.browser.newContext({
          viewport: { width: size.width, height: size.height },
          colorScheme: theme,
          reducedMotion: "reduce",
        });
        const page = await context.newPage();
        page.on("pageerror", (e) => errors.push(`${theme} ${size.name}: ${e.message}`));
        for (const s of SCREENS) {
          await page.goto(`${h.origin}${s.path}`);
          if (s.importFile !== undefined) {
            await page.locator('input[type="file"]').setInputFiles(filePayload(s.importFile));
          }
          await page.locator(s.waitFor).first().waitFor({ state: "visible" });
          for (const step of s.then ?? []) {
            await page.locator(step.click).first().click();
            await page.locator(step.waitFor).first().waitFor({ state: "visible" });
          }
          await settle(page);
          const file = join(OUT, screenFile(theme, size.name, s.id));
          mkdirSync(dirname(file), { recursive: true });
          await page.screenshot({ path: file, fullPage: true });
        }
        await context.close();
      }
      const zoomed = await h.browser.newContext({
        viewport: { width: 1280, height: 800 },
        deviceScaleFactor: DETAIL_SCALE,
        colorScheme: theme,
        reducedMotion: "reduce",
      });
      const page = await zoomed.newPage();
      for (const d of DETAILS) {
        await page.goto(`${h.origin}${d.path}`);
        const target = page.locator(d.selector).nth(d.nth ?? 0);
        await target.waitFor({ state: "visible" });
        await settle(page);
        const file = join(OUT, detailFile(theme, d.id));
        mkdirSync(dirname(file), { recursive: true });
        // A margin, so focus rings and corner marks drawn outside the box stay in the shot.
        const box = await target.boundingBox();
        if (box === null) throw new Error(`detail ${d.id}: ${d.selector} has no box`);
        const m = DETAIL_MARGIN;
        await page.screenshot({
          path: file,
          clip: {
            x: box.x - m,
            y: box.y - m,
            width: box.width + 2 * m,
            height: box.height + 2 * m,
          },
          fullPage: true,
        });
      }
      await zoomed.close();
    }
  } finally {
    await h.close();
  }
  for (const f of COMMITTED) {
    const target = join(COMMITTED_DIR, f.replace("/", "--"));
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(OUT, f), target);
  }
  process.stdout.write(
    `shots: ${plannedFiles().length} files in design/shots/harness, ${COMMITTED.length} copied to docs/screenshots\n`,
  );
  if (errors.length > 0) {
    process.stderr.write(`shots: page errors\n${errors.join("\n")}\n`);
    process.exitCode = 1;
  }
}

main().catch((e: unknown) => {
  process.stderr.write(`shots: ${(e as Error).message}\n`);
  process.exitCode = 1;
});
