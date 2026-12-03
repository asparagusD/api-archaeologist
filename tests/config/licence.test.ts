// The project licence (ADR-0041): plain MIT text in LICENSE so licence detection reads it, the
// same text shipped with the app beside the font licences, the same identifier in every manifest
// and bundle, no licence page added to the installer, and never in what the app exports.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const HOLDER = "Copyright (c) 2026 asparagusD (https://github.com/asparagusD)";

describe("project licence", () => {
  const licence = read("LICENSE");

  it("is the unmodified MIT text with the handle as holder", () => {
    const lines = licence.split("\n");
    expect(lines[0]).toBe("MIT License");
    expect(lines[2]).toBe(HOLDER);
    expect(licence).toContain(
      'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR',
    );
    expect(licence).not.toMatch(/except|exclud/i);
  });

  it("ships with the app beside the font licences, identical", () => {
    expect(read("public/licenses/API-Archaeologist-LICENSE.txt")).toBe(licence);
  });

  it("is declared as MIT in package.json, Cargo.toml and the bundle", () => {
    const pkg = JSON.parse(read("package.json")) as { license?: string; private?: boolean };
    expect(pkg.license).toBe("MIT");
    expect(pkg.private).toBe(true);
    expect(read("src-tauri/Cargo.toml")).toMatch(/^license = "MIT"$/m);
    const conf = JSON.parse(read("src-tauri/tauri.conf.json")) as {
      bundle: { license?: string; copyright?: string; licenseFile?: unknown };
    };
    expect(conf.bundle.license).toBe("MIT");
    expect(conf.bundle.copyright).toBe(HOLDER.replace("Copyright (c)", "Copyright ©"));
    // No licence page in the installer: the app needs no acceptance to install.
    expect(conf.bundle.licenseFile).toBeUndefined();
  });

  it("never reaches an export: no licence in the export code", () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.ts$/.test(name) && !/\.test\.ts$/.test(name)) files.push(p);
      }
    };
    walk("src/engine/export");
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) expect(read(f)).not.toMatch(/licen[cs]e/i);
  });
});
