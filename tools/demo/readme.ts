// `npm run demo:readme` (C10.5b, ADR-0036): films the product's own story for the README from
// the real app: the production build under the release CSP, the real worker, and a synthetic
// capture built here (example.test, no real traffic). Drop a capture, endpoints appear, a
// template is reconstructed, a value stays withheld, export. Writes docs/media/demo.png (the
// still) and docs/media/demo.apng.png (an animated PNG that loops). Development only: nothing
// here is imported from src/, so none of it can reach the production bundle.
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Locator, Page } from "playwright-core";
import { startProductionHarness } from "../browser/harness.ts";
import { har } from "../fixtures/harBuilder.ts";
import { apng, type Frame } from "./apng.ts";

const OUT = fileURLToPath(new URL("../../docs/media/", import.meta.url));
const VIEW = { width: 1024, height: 640 };

/** A small shop API on a reserved test domain. The session cookie is synthetic. */
function capture(): string {
  const b = har({ seed: 5 });
  const order = (id: number, total: number) =>
    b.entry((e) =>
      e
        .get(`https://shop.example.test/api/orders/${String(id)}`)
        .header("Accept", "application/json")
        .header("Cookie", "session=demo-session-0001")
        .status(200, "OK")
        .responseHeader("Content-Type", "application/json")
        .responseJson({ id, status: "paid", total }),
    );
  b.entry((e) =>
    e
      .get("https://shop.example.test/api/orders")
      .query("page", "1")
      .header("Accept", "application/json")
      .status(200, "OK")
      .responseHeader("Content-Type", "application/json")
      .responseJson({ items: [{ id: 1042 }, { id: 1043 }], next: 2 }),
  );
  order(1042, 18.5);
  order(1043, 42);
  order(1077, 7.25);
  b.entry((e) =>
    e
      .post("https://shop.example.test/api/orders")
      .header("Content-Type", "application/json")
      .jsonBody({ sku: "A-100", quantity: 1 })
      .status(201, "Created")
      .responseHeader("Content-Type", "application/json")
      .responseJson({ id: 1078, status: "open" }),
  );
  b.entry((e) =>
    e
      .get("https://shop.example.test/api/customers/me")
      .header("Accept", "application/json")
      .status(200, "OK")
      .responseHeader("Content-Type", "application/json")
      .responseJson({ name: "Example Customer" }),
  );
  return b.text();
}

/** A drawn pointer that follows the real mouse: the headless browser draws none. A string,
 *  because tools are type-checked without the DOM library. */
const CURSOR = `(() => {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("width", "18");
  svg.setAttribute("height", "18");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", "M1.5 1.5 L1.5 13 L4.5 10 L7 15 L9 14 L6.5 9 L10.5 9 Z");
  path.setAttribute("fill", "white");
  path.setAttribute("stroke", "black");
  path.setAttribute("stroke-linejoin", "round");
  svg.append(path);
  Object.assign(svg.style, { position: "fixed", left: "0", top: "0", zIndex: "2147483647", pointerEvents: "none" });
  document.body.append(svg);
  document.addEventListener("mousemove", (e) => {
    svg.style.transform = "translate(" + e.clientX + "px, " + e.clientY + "px)";
  });
})()`;

/** A file being dragged: enough for the drop area to light (types include "Files"). */
const DRAGGED = `(() => {
  const dt = new DataTransfer();
  dt.items.add(new File(["{}"], "shop.har", { type: "application/json" }));
  return dt;
})()`;

async function to(page: Page, target: Locator, steps = 12): Promise<void> {
  const box = await target.boundingBox();
  if (box === null) throw new Error("target has no box");
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5, { steps });
}

async function main(): Promise<void> {
  const h = await startProductionHarness();
  const frames: Frame[] = [];
  let still: Buffer | undefined;
  try {
    const context = await h.browser.newContext({
      viewport: VIEW,
      colorScheme: "light",
      reducedMotion: "no-preference",
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    const shoot = async (ms: number) => {
      const png = await page.screenshot();
      frames.push({ png, ms });
      return png;
    };

    await page.goto(h.origin);
    await page.locator(".dropzone").waitFor();
    await page.evaluate(CURSOR);
    await page.mouse.move(VIEW.width * 0.7, VIEW.height * 0.85);
    await shoot(1400);

    // 1. Drop a capture: the drop area lights as a file is dragged over it.
    const zone = page.locator(".dropzone");
    await to(page, zone, 16);
    // A synthetic drag (no drop: the window would open the placeholder); the real file goes
    // in through the file input, as a drop would hand it over.
    const dataTransfer = await page.evaluateHandle(DRAGGED);
    await zone.dispatchEvent("dragenter", { dataTransfer });
    await shoot(1200);
    await zone.dispatchEvent("dragleave", { dataTransfer });
    await page.getByLabel("Open a HAR file").setInputFiles({
      name: "shop.har",
      mimeType: "application/json",
      buffer: Buffer.from(capture()),
    });

    // 2. Endpoints appear.
    const rows = page.locator(".endpoint-option");
    await rows.first().waitFor();
    await page.waitForTimeout(900);
    await shoot(1600);

    // 3. A template is reconstructed from the observed paths (first opening in a session).
    const row = rows.filter({ hasText: "{id}" }).first();
    await to(page, row);
    await shoot(500);
    await row.click();
    for (let i = 0; i < 6; i++) {
      await page.waitForTimeout(110);
      await shoot(160);
    }
    await page.waitForTimeout(600);
    still = await shoot(2200);

    // 4. A value stays withheld: the session cookie in Headers.
    await page.keyboard.press("Alt+4");
    const reveal = page.getByRole("button", { name: "Reveal original value" }).first();
    await reveal.waitFor();
    await to(page, reveal);
    await shoot(2400);

    // 5. Export.
    const exportButton = page.getByRole("button", { name: /^Export/ }).first();
    await to(page, exportButton);
    await exportButton.click();
    await page.getByRole("dialog", { name: "Export" }).waitFor();
    await page.waitForTimeout(400);
    await shoot(2600);

    if (errors.length > 0) throw new Error(`page errors: ${errors.join(" | ")}`);
    await context.close();
  } finally {
    await h.close();
  }
  mkdirSync(OUT, { recursive: true });
  if (still === undefined) throw new Error("no still");
  writeFileSync(`${OUT}demo.png`, still);
  writeFileSync(`${OUT}demo.apng.png`, apng(frames));
  // --frames <dir>: every frame as its own PNG, for review.
  const dir = process.argv[process.argv.indexOf("--frames") + 1];
  if (process.argv.includes("--frames") && dir !== undefined) {
    mkdirSync(dir, { recursive: true });
    frames.forEach((f, i) => writeFileSync(`${dir}/${String(i).padStart(2, "0")}.png`, f.png));
  }
  const total = frames.reduce((n, f) => n + f.ms, 0);
  process.stdout.write(
    `demo:readme: ${String(frames.length)} frames, ${(total / 1000).toFixed(1)} s -> docs/media/demo.png, docs/media/demo.apng.png\n`,
  );
}

main().catch((e: unknown) => {
  process.stderr.write(`demo:readme: ${(e as Error).message}\n`);
  process.exitCode = 1;
});
