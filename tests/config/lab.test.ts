// The Stratum lab is development-only (C8.2): it is not a build input, and no module outside
// src/lab imports it, so `vite build` never ships it. Checked against the real build in C8.2.
import { describe, expect, it } from "vitest";
import { listFiles, readText } from "./read";

describe("lab stays out of production", () => {
  it("vite.config.ts declares no extra build input (only index.html is built)", () => {
    const config = readText("vite.config.ts");
    expect(config).not.toMatch(/rollupOptions|rolldownOptions|\binput\s*:/);
    expect(config).not.toMatch(/lab\.html/);
  });

  it("index.html does not reference the lab", () => {
    expect(readText("index.html")).not.toMatch(/\blab\b/);
  });

  it("no module outside src/lab imports from it", () => {
    const outside = listFiles("src").filter(
      (f) => /\.(ts|tsx|css)$/.test(f) && !f.startsWith("src/lab/"),
    );
    for (const f of outside) {
      expect(readText(f), f).not.toMatch(/from\s+["'][^"']*\blab\//);
    }
  });
});
