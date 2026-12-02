// The line grammar is drawn only by the grammar primitives (C8.3a): tools/grammar/check.mjs, run
// with the lint step, rejects dashed/dotted borders, the dash/dot/hatch patterns, dash arrays and
// the grammar classes anywhere else in src/.
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ALLOWED, findViolations, scan } from "../../tools/grammar/check.mjs";
import { repoRoot } from "./read";

const check = (file: string, text: string) => findViolations([{ path: file, text }]);

describe("grammar check", () => {
  it("passes on the repository as it is", () => {
    expect(scan(path.join(repoRoot, "src"), repoRoot)).toEqual([]);
  });

  it.each([
    ["src/ui/X.css", ".a { border: 1px dashed var(--ink); }"],
    ["src/ui/X.css", ".a { border-bottom-style: dotted; }"],
    ["src/ui/X.css", ".a { text-decoration-style: dashed; }"],
    ["src/ui/X.css", ".a { background: var(--pattern-hatch); }"],
    ["src/ui/X.css", ".a { background: var(--pattern-dash-x); }"],
    [
      "src/ui/X.css",
      ".a { background: repeating-linear-gradient(45deg, red 0 1px, blue 1px 2px); }",
    ],
    ["src/ui/X.tsx", 'const s = { borderStyle: "dotted" };'],
    ["src/ui/X.tsx", '<line strokeDasharray="4 3" />'],
    ["src/ui/X.tsx", '<span className="g-line g-inferred" />'],
  ])("flags %s: %s", (file, text) => {
    expect(check(file, text)).toHaveLength(1);
  });

  it("ignores the words in comments and visible copy", () => {
    expect(
      check("src/ui/X.tsx", "// dashed = inferred\n<p>dashed: inferred by the tool</p>"),
    ).toEqual([]);
    expect(check("src/ui/X.css", "/* border: 1px dashed — never */ .a { color: red; }")).toEqual(
      [],
    );
  });

  it("allows the grammar primitives and the token definitions", () => {
    for (const file of ALLOWED) {
      expect(check(file, ".a { background: var(--pattern-hatch); }")).toEqual([]);
    }
  });

  it("the CLI exits non-zero on a temporary violation and names the file", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "grammar-"));
    try {
      mkdirSync(path.join(dir, "src", "ui"), { recursive: true });
      writeFileSync(path.join(dir, "src", "ui", "Bad.css"), ".a { border: 1px dotted; }\n");
      const r = spawnSync(process.execPath, ["tools/grammar/check.mjs", dir], {
        cwd: repoRoot,
        encoding: "utf8",
      });
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("src/ui/Bad.css");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
