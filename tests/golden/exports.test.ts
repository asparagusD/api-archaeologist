// Golden exports (TEST_STRATEGY "Golden", SPEC §9.5, gate G5): the default bundle of each golden
// fixture equals tests/golden/out/<fixture>/ byte for byte, with no file missing or extra. A
// mismatch fails with a readable line diff. Goldens change only through `npm run golden:update`,
// whose diff is reviewed in the commit; this test never writes them.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { lineDiff } from "../../tools/golden/diff.ts";
import { GOLDEN_DIR, GOLDEN_FIXTURES, goldenBundle } from "../../tools/golden/exports.ts";

describe.each(GOLDEN_FIXTURES)("golden exports: %s", (fixture) => {
  const dir = path.join(GOLDEN_DIR, fixture);
  const files = goldenBundle(fixture);

  it("has exactly the bundle's files", () => {
    expect(existsSync(dir), `${dir} missing: run npm run golden:update and review`).toBe(true);
    expect(readdirSync(dir).sort()).toEqual(files.map((f) => f.name).sort());
  });

  it.each(files.map((f) => [f.name, f] as const))("%s matches byte for byte", (_name, f) => {
    const golden = readFileSync(path.join(dir, f.name), "utf8");
    expect(lineDiff(golden, f.text, `${fixture}/${f.name}`)).toBe("");
  });
});

describe("lineDiff", () => {
  it("is empty for equal text", () => {
    expect(lineDiff("a\nb\n", "a\nb\n")).toBe("");
  });

  it("shows the changed block with line numbers, context and -/+ lines", () => {
    const golden = ["one", "two", "three", "four", "five", "six", ""].join("\n");
    const actual = ["one", "two", "three", "FOUR", "4b", "five", "six", ""].join("\n");
    expect(lineDiff(golden, actual, "x.md")).toBe(
      [
        "--- golden x.md",
        "+++ actual x.md",
        "@@ golden lines 4-4, actual lines 4-5 @@",
        "  2: two",
        "  3: three",
        "- 4: four",
        "+ 4: FOUR",
        "+ 5: 4b",
        "  6: five",
        "  7: six",
      ].join("\n"),
    );
  });

  it("names a missing final newline and cuts long blocks", () => {
    expect(lineDiff("a\n", "a")).toContain("(final newline differs)");
    const long = lineDiff("x\n", Array.from({ length: 100 }, (_, i) => `l${i}`).join("\n"));
    expect(long).toMatch(/\.\.\. \d+ more lines$/);
    expect(long.split("\n").length).toBeLessThan(50);
  });
});
