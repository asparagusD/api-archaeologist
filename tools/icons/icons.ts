// `npm run icons` (C11.6b): writes the app icon set from the title-bar mark (tools/icons/mark.ts)
// into src-tauri/icons/ and public/favicon.png. Every PNG and .ico size is drawn at that size;
// only the macOS icon.icns comes from `tauri icon`, run on a 1024 px drawing in a temporary
// folder (no other file of its output is kept). Run it again after the mark or the light ground
// or ink tokens change, and commit the result.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ico, lightToken, png, render } from "./mark.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));
const icons = join(root, "src-tauri", "icons");
const tokens = readFileSync(join(root, "src", "styles", "tokens.css"), "utf8");
const paper = lightToken(tokens, "ground");
const ink = lightToken(tokens, "ink");
const draw = (size: number) => png(size, render(size, paper, ink));

/** Every PNG tauri.conf.json or the Windows package can ask for, by its file name. */
const PNGS: Record<string, number> = {
  "32x32.png": 32,
  "128x128.png": 128,
  "128x128@2x.png": 256,
  "icon.png": 512,
  "Square30x30Logo.png": 30,
  "Square44x44Logo.png": 44,
  "Square71x71Logo.png": 71,
  "Square89x89Logo.png": 89,
  "Square107x107Logo.png": 107,
  "Square142x142Logo.png": 142,
  "Square150x150Logo.png": 150,
  "Square284x284Logo.png": 284,
  "Square310x310Logo.png": 310,
  "StoreLogo.png": 50,
};
/** The handoff's 16, 32, 48 and 256, plus 20, 24, 40 and 64 so 125%, 150% and 200% display
 *  scaling get a drawn image instead of a resampled one. */
const ICO_SIZES = [16, 20, 24, 32, 40, 48, 64, 256];

for (const [name, size] of Object.entries(PNGS)) writeFileSync(join(icons, name), draw(size));
writeFileSync(
  join(icons, "icon.ico"),
  ico(ICO_SIZES.map((size) => ({ size, px: render(size, paper, ink) }))),
);
writeFileSync(join(root, "public", "favicon.png"), draw(32));

const tmp = mkdtempSync(join(tmpdir(), "icons-"));
try {
  const source = join(tmp, "source.png");
  writeFileSync(source, draw(1024));
  const cli = join(root, "node_modules", "@tauri-apps", "cli", "tauri.js");
  execFileSync(process.execPath, [cli, "icon", source, "--output", join(tmp, "out")], {
    cwd: root,
    stdio: "ignore",
  });
  copyFileSync(join(tmp, "out", "icon.icns"), join(icons, "icon.icns"));
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
process.stdout.write(
  `icons: ${String(Object.keys(PNGS).length)} PNGs, icon.ico (${ICO_SIZES.join(", ")}), icon.icns, public/favicon.png\n`,
);
