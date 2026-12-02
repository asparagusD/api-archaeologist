// Screenshot and smoke-test harness (C8.6b): the manifest covers every lab page the lab shell
// routes, both themes and both handoff sizes; the committed set is a small subset of one run;
// the harness drives the installed Edge on loopback only; and the dependency stays pinned.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  COMMITTED,
  DETAIL_SCALE,
  DETAILS,
  LAB_PAGES,
  plannedFiles,
  SCREENS,
  SIZES,
  THEMES,
} from "../../tools/shots/manifest.ts";

const repoFile = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

describe("shots manifest", () => {
  it("covers every lab page the lab routes", () => {
    const lab = repoFile("src/lab/Lab.tsx");
    const routed = [...lab.matchAll(/id: "([a-z]+)"/g)].map((m) => m[1]);
    expect([...LAB_PAGES].sort()).toEqual([...routed, "shell"].sort());
  });

  it("shoots every screen in both themes at 1280x800 and 1024x640, details at 4x", () => {
    expect(THEMES).toEqual(["light", "dark"]);
    expect(SIZES.map((s) => s.name)).toEqual(["1280x800", "1024x640"]);
    expect(DETAIL_SCALE).toBe(4);
    const files = plannedFiles();
    expect(files).toHaveLength(2 * (2 * SCREENS.length + DETAILS.length));
    expect(new Set(files).size).toBe(files.length);
  });

  it("commits a small subset of one run", () => {
    expect(COMMITTED.length).toBeLessThanOrEqual(6);
    for (const f of COMMITTED) expect(plannedFiles()).toContain(f);
  });

  it("opens only synthetic input: a committed fixture or inline text", () => {
    for (const s of SCREENS) {
      if (s.importFile !== undefined && "fixture" in s.importFile) {
        expect(repoFile(`tests/fixtures/${s.importFile.fixture}.har`).length).toBeGreaterThan(0);
      }
    }
  });
});

describe("browser harness", () => {
  it("drives the installed Edge on loopback, with no HMR socket", () => {
    const h = repoFile("tools/browser/harness.ts");
    expect(h).toMatch(/channel: "msedge"/);
    expect(h).toMatch(/host: "127\.0\.0\.1"/);
    expect(h).toMatch(/hmr: false/);
    expect(h).toMatch(/cacheDir: .*\.vite-harness/);
  });

  it("pins playwright-core exactly as a dev dependency, never at run time", () => {
    const pkg = JSON.parse(repoFile("package.json")) as Record<string, Record<string, string>>;
    expect(pkg.devDependencies?.["playwright-core"]).toMatch(/^\d+\.\d+\.\d+$/);
    expect(pkg.dependencies?.["playwright-core"]).toBeUndefined();
  });

  it("is ignored by git except the committed screenshots", () => {
    expect(repoFile(".gitignore")).toMatch(/^design\/shots\/harness\/$/m);
  });
});
